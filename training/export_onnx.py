"""Turn a trained model into the file the website runs in the browser.

    python export_onnx.py dataset.npz model model.onnx

Weights are stored as 16-bit numbers, which halves the download. Besides the three heads the file returns
  embedding  128 numbers per photo, used to find the most similar reference photos
  cells      the species scores of every part of the photo, used to show where the model looked
  map        the same scores averaged over larger windows, used to find the target in a wide photo
"""
import sys

import numpy as np
import onnx
import tensorflow as tf
import tf2onnx
from onnx import TensorProto, helper, numpy_helper

EMBEDDING = 128


def projection(model, photos):
    """The directions in which the training photos differ most."""
    pooled = [model(tf.image.resize(tf.cast(photos[k:k + 64], tf.float32), (256, 256)), training=False)[0].numpy()
              for k in range(0, len(photos), 64)]
    pooled = np.concatenate(pooled)
    mean = pooled.mean(0)
    pick = np.random.RandomState(0).permutation(len(pooled))[:4000]
    axes = np.linalg.svd(pooled[pick] - mean, full_matrices=False)[2][:EMBEDDING].T
    return mean, axes


def to_half(graph):
    """Store large weights as float16 and cast them back when the file is loaded."""
    casts, kept = [], []
    for t in graph.initializer:
        a = numpy_helper.to_array(t)
        if a.dtype == np.float32 and a.size > 256:
            kept.append(numpy_helper.from_array(a.astype(np.float16), t.name + '_half'))
            casts.append(helper.make_node('Cast', [t.name + '_half'], [t.name], to=TensorProto.FLOAT))
        else:
            kept.append(t)
    nodes = casts + list(graph.node)
    del graph.initializer[:], graph.node[:]
    graph.initializer.extend(kept)
    graph.node.extend(nodes)


def main(dataset, name, out):
    data = np.load(dataset)
    model = tf.keras.models.load_model(name + '.keras', compile=False)
    mean, axes = projection(model, data['X'][~data['heldout']])
    trained = next(layer for layer in model.layers if isinstance(layer, tf.keras.Model))
    # the same network without a fixed photo size
    base = tf.keras.applications.EfficientNetV2B0(include_top=False, weights=None, input_shape=(None, None, 3))
    base.set_weights(trained.get_weights())
    species, feature, stage = (model.get_layer(n) for n in ('head', 'attr', 'stage'))

    @tf.function(input_signature=[tf.TensorSpec((1, None, None, 3), tf.float32, name='image')])
    def run(image):
        centre, directions = tf.constant(mean, tf.float32), tf.constant(axes, tf.float32)
        f = base(image, training=False)
        pooled = tf.reduce_mean(f, [1, 2])
        windows = tf.nn.avg_pool2d(f, 8, 1, 'VALID')
        return {
            'logits': species(pooled),
            'attr': feature(pooled),
            'stage': stage(pooled),
            'embedding': tf.math.l2_normalize(tf.matmul(pooled - centre, directions), 1),
            'cells': tf.tensordot(f, species.kernel, 1) + species.bias,
            'map': tf.tensordot(windows, species.kernel, 1) + species.bias,
        }

    proto, _ = tf2onnx.convert.from_function(run, input_signature=run.input_signature, opset=17)
    to_half(proto.graph)

    # tf2onnx leaves the constants of the input normalisation as open inputs; store their values in the file
    captured = {inner.name: value for value, inner in run.get_concrete_function().graph.captures}
    image = [i for i in proto.graph.input if i.name == 'image']
    for i in proto.graph.input:
        if i.name != 'image':
            proto.graph.initializer.append(numpy_helper.from_array(captured[i.name].numpy(), i.name))
    del proto.graph.input[:]
    proto.graph.input.extend(image)

    onnx.checker.check_model(proto)
    onnx.save(proto, out)


if __name__ == '__main__':
    main(*sys.argv[1:4])
