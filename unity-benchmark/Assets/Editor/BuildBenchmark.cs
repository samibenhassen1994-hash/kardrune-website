using UnityEngine;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEditor.Build.Reporting;
public static class BuildBenchmark {
 public static void Build(){
  var data=AssetDatabase.LoadAssetAtPath<UniversalRendererData>("Assets/BenchmarkRenderer.asset");if(!data){data=ScriptableObject.CreateInstance<UniversalRendererData>();AssetDatabase.CreateAsset(data,"Assets/BenchmarkRenderer.asset");}
  var pipeline=AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>("Assets/BenchmarkURP.asset");if(!pipeline){pipeline=UniversalRenderPipelineAsset.Create(data);AssetDatabase.CreateAsset(pipeline,"Assets/BenchmarkURP.asset");}pipeline.msaaSampleCount=1;pipeline.renderScale=1;pipeline.supportsHDR=false;pipeline.shadowDistance=0;
  GraphicsSettings.defaultRenderPipeline=pipeline;QualitySettings.renderPipeline=pipeline;
  var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
  new GameObject("Benchmark").AddComponent<Benchmark>();
  EditorSceneManager.SaveScene(scene,"Assets/Benchmark.unity");
  PlayerSettings.companyName="KardRune";PlayerSettings.productName="KardRune Web Comparison";
  PlayerSettings.colorSpace=ColorSpace.Linear;PlayerSettings.WebGL.compressionFormat=WebGLCompressionFormat.Gzip;PlayerSettings.WebGL.decompressionFallback=false;
  PlayerSettings.WebGL.dataCaching=true;PlayerSettings.WebGL.memorySize=256;
  PlayerSettings.SetApiCompatibilityLevel(UnityEditor.Build.NamedBuildTarget.WebGL,ApiCompatibilityLevel.NET_Standard);
  PlayerSettings.stripEngineCode=true;PlayerSettings.SetManagedStrippingLevel(UnityEditor.Build.NamedBuildTarget.WebGL,ManagedStrippingLevel.Low);
  var shaders=new[]{Shader.Find("Universal Render Pipeline/Lit"),Shader.Find("Universal Render Pipeline/Unlit"),Shader.Find("Shader Graphs/glTF-pbrMetallicRoughness"),Shader.Find("KardRune/BenchmarkFX")};
  var settings=new SerializedObject(AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/GraphicsSettings.asset")[0]);var always=settings.FindProperty("m_AlwaysIncludedShaders");foreach(var s in shaders)if(s){always.InsertArrayElementAtIndex(always.arraySize);always.GetArrayElementAtIndex(always.arraySize-1).objectReferenceValue=s;}settings.ApplyModifiedProperties();
  AssetDatabase.SaveAssets();
  var report=BuildPipeline.BuildPlayer(new BuildPlayerOptions{scenes=new[]{"Assets/Benchmark.unity"},locationPathName="../benchmarks/unity",target=BuildTarget.WebGL,options=BuildOptions.None});
  if(report.summary.result!=BuildResult.Succeeded)throw new System.Exception("Web build failed: "+report.summary.result);
  System.IO.File.WriteAllText("../benchmarks/unity/index.html","<!doctype html><meta charset=\"utf-8\"><meta http-equiv=\"refresh\" content=\"0;url=../test.html?engine=unity\"><a href=\"../test.html?engine=unity\">Apri il confronto Unity</a>");
 }
}
