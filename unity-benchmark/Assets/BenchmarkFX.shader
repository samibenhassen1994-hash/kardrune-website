Shader "KardRune/BenchmarkFX" {
 Properties { _MainTex("Atlas",2D)="white"{} _Color("Color",Color)=(1,1,1,1) }
 SubShader {Tags {"RenderPipeline"="UniversalPipeline" "Queue"="Transparent" "RenderType"="Transparent"} Pass {Blend SrcAlpha One ZWrite Off Cull Off
 HLSLPROGRAM
 #pragma vertex vert
 #pragma fragment frag
 #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
 struct A{float4 vertex:POSITION;float2 uv:TEXCOORD0;};struct V{float4 position:SV_POSITION;float2 uv:TEXCOORD0;};
 TEXTURE2D(_MainTex);SAMPLER(sampler_MainTex);float4 _MainTex_ST;float4 _Color;
 V vert(A i){V o;o.position=TransformObjectToHClip(i.vertex.xyz);o.uv=i.uv*_MainTex_ST.xy+_MainTex_ST.zw;return o;}
 half4 frag(V i):SV_Target{return SAMPLE_TEXTURE2D(_MainTex,sampler_MainTex,i.uv)*_Color;}
 ENDHLSL }
 }
}
