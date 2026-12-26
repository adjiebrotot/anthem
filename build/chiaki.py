"""The CHiAKi voice of the Vocal menu, made ready for the browser (docs/assets/chiaki/).

    PY=~/.anthem-venv/bin/python; $PY -m pip install onnx pyyaml        # once
    $PY build/chiaki.py Chiaki.zip                                      # only to update the voicebank (about 1 min)

CHiAKi (chiaki.ch/en/character/chiaki) is a DiffSinger voicebank by Chiaki.C. Its terms allow embedding it in notation
software and web pages, and quantizing or optimizing the files to run them, with the credit, the version and a link to
the terms (all three are in the FAQ of every page that has it, pages.py chiaki_answer(), and in the folder's README.txt).
They do not allow giving the voicebank away by itself: a new version comes from the official download,
https://huggingface.co/chiakic/chiaki-diffsinger (Chiaki.zip; the zip's hash is checked against SHA256).

What the page runs is what the zip holds, cut and packed for a browser, with the numbers unchanged but for rounding:
- the diffusion loops are cut open (`cut()`): the page runs one step at a time, so a jump stops it, the graphics card is
  free between steps, and it can use a better solver in fewer steps (chiaki-worker.js);
- the vocoder starts after its sound source, which the page makes itself: the phase then goes on from one stretch of
  a phrase to the next;
- weights are 8 bits with a scale per channel (about 36 dB below the signal in the mel and in the sound), and the
  position tables stop at MAX_TOKENS;
- each model is a gzip file in parts of at most PART bytes, named by content: the page keeps them in Cache Storage and
  a lost connection costs one part. manifest.json lists them with the phonemes, languages and settings.
"""
import argparse
import gzip
import hashlib
import json
import zipfile
from pathlib import Path

import numpy as np
import onnx
import yaml
from onnx import TensorProto as TP, compose, helper as h, numpy_helper as nh

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'docs' / 'assets' / 'chiaki'
VERSION = '1.8.3'
SHA256 = '2fe632a2b28c7151422da4b1c9d706477717b1d86bbd69615d5c3c33ad6540b3'
MAX_TOKENS = 512            # phonemes in one phrase (vocal.js sings at most 24 notes in one)
PART = 8 * 1024 * 1024
F, I, BL = TP.FLOAT, TP.INT64, TP.BOOL


# ---------------------------------------------------------------- cutting a graph

def flat(model):
    """Every node and initializer of a graph and of the If and Loop bodies in it, in one scope."""
    nodes, inits = [], {}

    def walk(g):
        inits.update((t.name, t) for t in g.initializer)
        for n in g.node:
            for a in n.attribute:
                if a.HasField('g'):
                    walk(a.g)
            nodes.append(n)
    walk(model.graph)
    return nodes, inits


def maker(nodes, out):
    return next(n for n in nodes if out in n.output)


def cut(model, inputs: dict, outputs: dict):
    """The part of a graph between tensors. inputs, outputs: {tensor name: (new name, type, shape)}."""
    nodes, inits = flat(model)
    made = {o: n for n in nodes for o in n.output if o}
    want, keep, used, seen = list(outputs), {}, set(), set()
    while want:
        x = want.pop()
        if not x or x in inputs or x in seen:
            continue
        seen.add(x)
        if x in inits:
            used.add(x)
            continue
        n = made[x]
        assert n.op_type not in ('If', 'Loop'), f'{x} comes out of a {n.op_type}'
        keep[id(n)] = n
        want.extend(n.input)
    order, have, todo = [], set(inputs) | used, list(keep.values())
    while todo:             # the bodies come before their node in flat(): put them in order again
        ready = [n for n in todo if all(not i or i in have for i in n.input)]
        assert ready, 'a loop is left in the graph'
        order += ready
        have.update(o for n in ready for o in n.output)
        todo = [n for n in todo if not any(n is r for r in ready)]
    name = {k: v[0] for k, v in {**inputs, **outputs}.items()}
    new = []
    for n in order:
        c = onnx.NodeProto()
        c.CopyFrom(n)
        c.input[:] = [name.get(x, x) for x in c.input]
        c.output[:] = [name.get(x, x) for x in c.output]
        new.append(c)
    taken = {x for n in new for x in n.input}
    g = h.make_graph(new, 'chiaki', [h.make_tensor_value_info(*v) for v in inputs.values() if v[0] in taken],
                     [h.make_tensor_value_info(*v) for v in outputs.values()], [inits[u] for u in sorted(used)])
    opset = max(o.version for o in model.opset_import if o.domain == '')
    m = h.make_model(g, opset_imports=[h.make_opsetid('', opset)])
    m.ir_version = 8
    onnx.checker.check_model(m)
    return m


def join(encoder, model, names=('encoder_out',)):
    """The phoneme encoder and the model that reads it, as one. Inputs of the same name are the same input."""
    e = compose.add_prefix(encoder, 'enc_')
    r = compose.merge_models(e, model, io_map=[('enc_' + n, n) for n in names])
    name = {i.name: i.name[4:] for i in r.graph.input if i.name.startswith('enc_')}
    inputs = {}
    for i in r.graph.input:
        i.name = name.get(i.name, i.name)
        inputs.setdefault(i.name, i)
    inputs = [onnx.ValueInfoProto.FromString(i.SerializeToString()) for i in inputs.values()]
    del r.graph.input[:]
    r.graph.input.extend(inputs)
    for n in r.graph.node:
        n.input[:] = [name.get(x, x) for x in n.input]
    outs = [o for o in r.graph.output if not o.name.startswith('enc_')]
    outs = [onnx.ValueInfoProto.FromString(o.SerializeToString()) for o in outs]
    del r.graph.output[:]
    r.graph.output.extend(outs)
    return r


def number(inits, nodes, name):
    t = inits.get(name)
    return float(nh.to_array(t if t is not None else maker(nodes, name).attribute[0].t).ravel()[0])


def step(model, nodes, inits, loop, prefix, dt):
    """One step of a diffusion loop, as its velocity's Euler step: y = x + dt * v(x, t, cond). Returns (model, bins)."""
    body = next(a.g for a in loop.attribute if a.HasField('g'))
    bins = int(inits[next(n for n in body.node if n.op_type == 'MatMul').input[1]].dims[0])
    x = [1, 1, bins, 'f']
    return cut(model, {body.input[2].name: ('x', F, x), prefix + 'Gather_2_output_0': ('t', F, [1]), prefix + dt: ('dt', F, [1]),
                       prefix + 'backbone/cache.0': ('cond', F, [1, 'c', 'f'])}, {body.output[1].name: ('y', F, x)}), bins


def split(bank) -> tuple[dict, dict]:
    """The voicebank's models as the page runs them, and the settings that go with them."""
    models, cfg = {}, {}
    n, fr = [1, 'n'], [1, 'f']
    spk = ('spk_embed', F, [1, 'f', 384])
    models['dur'] = join(bank('files/linguistic-dur.onnx'), bank('files/dur.onnx'), ('encoder_out', 'x_masks'))

    m = bank('files/pitch.onnx')
    nodes, inits = flat(m)
    P = '/pitch_predictor/'
    pre = cut(m, {'encoder_out': ('encoder_out', F, [1, 'n', 384]), 'ph_dur': ('ph_dur', I, n), 'note_midi': ('note_midi', F, [1, 'k']),
                  'note_dur': ('note_dur', I, [1, 'k']), 'pitch': ('pitch', F, fr), 'expr': ('expr', F, fr), 'retake': ('retake', BL, fr),
                  'spk_embed': spk}, {P + 'backbone/cache.0': ('cond', F, [1, 'c', 'f']), 'base_pitch': ('base', F, fr)})
    models['pitch-in'] = join(bank('files/linguistic-pitch.onnx'), pre)
    models['pitch-step'], bins = step(m, nodes, inits, maker(nodes, P + 'Loop_output_0'), P, 'Div_output_0')
    models['pitch-out'] = cut(m, {P + 'Loop_output_0': ('x', F, [1, 1, bins, 'f']), 'base_pitch': ('base', F, fr)}, {'pitch_pred': ('pitch', F, fr)})
    cfg['pitch'] = dict(bins=bins, noise=1)

    m = bank('files/variance.onnx')
    nodes, inits = flat(m)
    conds, last = {}, {'pitch': ('pitch', F, fr)}
    for loop in [x for x in nodes if x.op_type == 'Loop']:
        P = loop.output[0][:-len('Loop_output_0')]
        key = 'breath' if P.startswith('br_') else 'tension'
        models[key + '-step'], bins = step(m, nodes, inits, loop, P, 'Div_output_0')
        noise = next(number(inits, nodes, x) for x in maker(nodes, loop.input[2]).input if x.endswith('_tau'))
        cfg[key] = dict(bins=bins, noise=round(noise, 6))
        conds[P + 'backbone/cache.0'] = (key + '_cond', F, [1, 'c', 'f'])
        last[loop.output[0]] = (key + '_x', F, [1, 1, bins, 'f'])
    pre = cut(m, {'encoder_out': ('encoder_out', F, [1, 'n', 384]), 'ph_dur': ('ph_dur', I, n), 'pitch': ('pitch', F, fr),
                  'breathiness': ('breathiness', F, fr), 'tension': ('tension', F, fr), 'retake': ('retake', BL, [1, 'f', 2]),
                  'spk_embed': spk}, conds)
    models['variance-in'] = join(bank('files/linguistic-variance.onnx'), pre)
    models['variance-out'] = cut(m, last, {'breathiness_pred': ('breathiness', F, fr), 'tension_pred': ('tension', F, fr)})

    m = bank('files/acoustic.onnx')
    nodes, inits = flat(m)
    P = '/diffusion/'
    given = {'tokens': ('tokens', I, n), 'languages': ('languages', I, n), 'durations': ('durations', I, n), 'f0': ('f0', F, fr),
             'tension': ('tension', F, fr), 'breathiness': ('breathiness', F, fr), 'gender': ('gender', F, fr),
             'velocity': ('velocity', F, fr), 'spk_embed': spk, 'depth': ('depth', F, [])}
    models['mel-in'] = cut(m, given, {P + 'backbone/cache.0': ('cond', F, [1, 'c', 'f']), P + 'Unsqueeze_1_output_0': ('first', F, [1, 1, 128, 'f']),
                                      P + 'Max_output_0': ('t0', F, [])})
    models['mel-step'], bins = step(m, nodes, inits, maker(nodes, P + 'Loop_output_0'), P, 'Div_1_output_0')
    models['mel-out'] = cut(m, {**given, P + 'If_2_output_0': ('x', F, [1, 1, bins, 'f'])}, {'mel': ('mel', F, [1, 'f', bins])})
    cfg['mel'] = dict(bins=bins, noise=1)

    m = bank(f'dsvocoder/{bank.yaml("dsvocoder/vocoder.yaml")["model"]}')
    nodes, inits = flat(m)
    G = '/generator/'
    models['sound'] = cut(m, {'/Transpose_output_0': ('mel', F, [1, 128, 'f']), G + 'Transpose_output_0': ('source', F, [1, 1, 's'])},
                          {G + 'Tanh_output_0': ('wave', F, [1, 1, 's'])})
    # the source: nine harmonics of the note and a little noise, through one linear layer and a tanh
    mix = maker(nodes, G + 'm_source/l_linear/MatMul_output_0').input[1]
    cfg['source'] = dict(mix=nh.to_array(inits[mix]).ravel().tolist(), bias=number(inits, nodes, 'generator.m_source.l_linear.bias'))
    return models, cfg


# ---------------------------------------------------------------- packing

AXIS = {'MatMul': -1, 'ConvTranspose': 1}       # the axis with a scale each: what a weight's rows go to


def pack(model):
    """Weights as 8 bits and a scale per channel (DequantizeLinear), the position tables short and at half precision."""
    m = onnx.ModelProto()
    m.CopyFrom(model)
    uses = {}
    for n in m.graph.node:
        for x in n.input:
            uses.setdefault(x, n.op_type)
    inits, nodes = [], []
    for t in m.graph.initializer:
        a, q = nh.to_array(t), t.name + '_q'
        if a.dtype != np.float32 or a.size < 1024:
            inits.append(t)
        elif a.shape[0] == 8192 and uses.get(t.name) == 'Slice':
            inits.append(nh.from_array(a[:MAX_TOKENS].astype(np.float16), q))
            nodes.append(h.make_node('Cast', [q], [t.name], to=F))
        else:
            ax = AXIS.get(uses.get(t.name), 0) % a.ndim
            rest = tuple(i for i in range(a.ndim) if i != ax)
            scale = np.maximum(np.abs(a).max(axis=rest, keepdims=True), 1e-9) / 127
            inits += [nh.from_array(np.clip(np.round(a / scale), -127, 127).astype(np.int8), q),
                      nh.from_array(scale.ravel().astype(np.float32), t.name + '_s')]
            nodes.append(h.make_node('DequantizeLinear', [q, t.name + '_s'], [t.name], axis=ax))
    nodes += m.graph.node
    del m.graph.initializer[:], m.graph.node[:], m.graph.value_info[:]      # the shapes noted for the long tables
    m.graph.initializer.extend(inits)
    m.graph.node.extend(nodes)
    onnx.checker.check_model(m)
    return m


class Bank:
    def __init__(self, path: Path):
        got = hashlib.sha256(path.read_bytes()).hexdigest()
        if got != SHA256:
            raise SystemExit(f'{path} is not CHiAKi v{VERSION} (sha256 {got}): set VERSION and SHA256 for a new one')
        self.z = zipfile.ZipFile(path)

    def read(self, name):
        return self.z.read('Chiaki/' + name)

    def yaml(self, name):
        return yaml.safe_load(self.read(name))

    def __call__(self, name):
        return onnx.load_from_string(self.read(name))


def words(bank: Bank) -> dict:
    """Phonemes and languages by number, and the pinyin dictionary (chiaki-words.js reads the other languages)."""
    zh = {str(e['grapheme']): ' '.join(p.split('/')[1] for p in e['phonemes']) for e in bank.yaml('dsdur/dsdict-zh.yaml')['entries']
          if str(e['grapheme']).isascii() and str(e['grapheme']).isalpha() and all(p.startswith('zh/') for p in e['phonemes'])}
    return dict(phonemes=json.loads(bank.read('files/phonemes.json')), languages=json.loads(bank.read('files/languages.json')), pinyin=zh)


README = f'''CHiAKi for Anthem Madness (anthem.adjiebrotots.com)

These files are part of the site's music player: the voice "CHiAKi" of its Vocal menu. They hold the CHiAKi voicebank
v{VERSION} (DiffSinger), cut and packed to run in a browser by build/chiaki.py. They are not the voicebank: to make songs
with CHiAKi, download it from its own page, https://chiaki.ch/en/character/chiaki

Vocal: CHiAKi (DiffSinger), voicebank v{VERSION}, by Chiaki.C
Terms of use: https://chiaki.ch/en/character/chiaki#chiaki-terms (the text that came with this version: terms.txt)
Vocoder: Chiaki-Vocoder by Chiaki.C, Apache License 2.0 (vocoder-LICENSE.txt, vocoder-NOTICE.txt)
Changes: weights rounded to 8 bits, diffusion loops and the vocoder's sound source moved into the page's own code.
'''


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('zip', type=Path, help='the official Chiaki.zip')
    bank = Bank(ap.parse_args().zip)
    models, cfg = split(bank)
    OUT.mkdir(parents=True, exist_ok=True)
    files, total = {}, 0
    for name, m in models.items():
        raw = pack(m).SerializeToString()
        z = gzip.compress(raw, 9, mtime=0)
        parts = [z[i:i + PART] for i in range(0, len(z), PART)]
        files[name] = dict(size=len(raw), parts=[])
        for p in parts:
            sha = hashlib.sha256(p).hexdigest()
            part = f'{name}-{len(files[name]["parts"])}-{sha[:10]}.bin'
            (OUT / part).write_bytes(p)
            files[name]['parts'].append([part, len(p), sha])
        total += len(z)
        print(f'{name:13s} {len(raw) / 1e6:6.1f} MB, {len(z) / 1e6:5.1f} MB packed')
    d = bank.yaml('dsconfig.yaml')
    manifest = dict(version=VERSION, bytes=total, rate=d['sample_rate'], hop=d['hop_size'], depth=d['max_depth'], **cfg, files=files,
                    speaker=[round(float(x), 6) for x in np.frombuffer(bank.read('embeds/chiaki.emb'), '<f4')], **words(bank))
    (OUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, separators=(',', ':')))
    (OUT / 'README.txt').write_text(README)
    (OUT / 'terms.txt').write_bytes(bank.read('terms.txt'))
    (OUT / 'vocoder-LICENSE.txt').write_bytes(bank.read('dsvocoder/LICENSE'))
    (OUT / 'vocoder-NOTICE.txt').write_bytes(bank.read('dsvocoder/NOTICE.txt'))
    keep = {p[0] for f in files.values() for p in f['parts']}
    for old in OUT.glob('*.bin'):
        if old.name not in keep:
            old.unlink()
    print(f'CHiAKi v{VERSION}: {total / 1e6:.1f} MB in {len(keep)} files')


if __name__ == '__main__':
    main()
