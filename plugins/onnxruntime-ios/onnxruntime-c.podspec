# Same library as the public onnxruntime-c pod, taken from Microsoft's NuGet package.
# The public pod's download host stopped presenting a valid certificate in December 2026.
Pod::Spec.new do |s|
  s.name = 'onnxruntime-c'
  s.version = '1.24.3'
  s.summary = 'ONNX Runtime C and C++ API'
  s.homepage = 'https://github.com/microsoft/onnxruntime'
  s.license = { :type => 'MIT' }
  s.authors = 'Microsoft'
  s.platform = :ios, '15.1'
  s.source = {
    :http => 'https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/1.24.3/microsoft.ml.onnxruntime.1.24.3.nupkg',
    :type => 'zip',
    :flatten => false,
    :sha256 => 'e4ab3b236c1b803e1e7167fe9a75caa1b82a2fd4ae82abbd130937c07517bcdb'
  }
  s.prepare_command = <<-CMD
    unzip -q -o runtimes/ios/native/onnxruntime.xcframework.zip
    rm -rf Headers
    cp -R onnxruntime.xcframework/ios-arm64/onnxruntime.framework/Headers Headers
  CMD
  s.source_files = 'Headers/*.h'
  s.vendored_frameworks = 'onnxruntime.xcframework'
  s.static_framework = true
  s.library = 'c++'
  s.weak_framework = 'CoreML'
end
