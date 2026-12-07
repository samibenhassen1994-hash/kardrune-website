import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;

const benchmarkAvailable = true;

Future<void> openBenchmark(BuildContext context) async {
  await Navigator.of(context).push(MaterialPageRoute<void>(
    builder: (_) => const _Benchmark(),
  ));
}

class _Benchmark extends StatefulWidget {
  const _Benchmark();
  @override
  State<_Benchmark> createState() => _BenchmarkState();
}

class _BenchmarkState extends State<_Benchmark> {
  web.HTMLIFrameElement? _frame;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Unity / Three.js')),
    body: HtmlElementView.fromTagName(
      tagName: 'iframe',
      onElementCreated: (element) {
        final frame = _frame = element as web.HTMLIFrameElement;
        frame.title = 'Unity / Three.js';
        frame.src = Uri.parse(web.document.baseURI)
            .resolve('/benchmarks/?v=20261207b').toString();
        frame.allow = 'autoplay; fullscreen';
        frame.style..border = '0'..width = '100%'..height = '100%';
      },
    ),
  );

  @override
  void dispose() {
    _frame?.src = 'about:blank';
    _frame = null;
    super.dispose();
  }
}
