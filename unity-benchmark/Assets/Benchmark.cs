using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using UnityEngine;
using GLTFast;
public class Benchmark:MonoBehaviour {
 [DllImport("__Internal")] static extern void KRReady();
 [DllImport("__Internal")] static extern void KRFrame(float dt);
 [DllImport("__Internal")] static extern void KRError(string message);
 [Serializable] public class Config {public string baseUrl;public Hero[] roster;public BenchmarkEffects.Atlas[] effects;}
 [Serializable] public class Hero {public string hero,file,skill,clip;public float height,attackDuration,skillDuration;public Basic basic;public Skill config;}
 [Serializable] public class Basic {public string attack,critical,hit;}
 [Serializable] public class Skill {public float rate,impact,duration,vfxAt,effectSize,chargeAt,castAt;public string effect,target;}
 [Serializable] public class Action {public int id,actor,target;public string kind;public bool critical,presentationSkill,manual;public string type;public float time,endAt;}
 [Serializable] public class Player {public float x,z,hp;public Action action;}
 [Serializable] public class Snapshot {public float time;public string state;public Player[] players;public Action[] events;}
 [Serializable] public class View {public float yaw,zoom;public int width,height;}
 readonly List<GltfImport> imports=new();readonly GameObject[] actors=new GameObject[6];readonly Animation[] animators=new Animation[6];
 BenchmarkEffects effects;int lastEvent;Config config;Snapshot snapshot;Camera cameraView;float received,yaw= -.765f,zoom=1;bool ready;
 void Awake(){Application.targetFrameRate=-1;QualitySettings.vSyncCount=0;cameraView=new GameObject("Camera").AddComponent<Camera>();cameraView.fieldOfView=34;cameraView.nearClipPlane=.1f;cameraView.farClipPlane=100;cameraView.backgroundColor=new Color(.65f,.77f,.87f);cameraView.clearFlags=CameraClearFlags.SolidColor;
  RenderSettings.ambientMode=UnityEngine.Rendering.AmbientMode.Trilight;RenderSettings.ambientSkyColor=new Color(.81f,.87f,1);RenderSettings.ambientGroundColor=new Color(.27f,.25f,.36f);
  foreach(var pos in new[]{new Vector3(0,7,5),new Vector3(-5,4,1),new Vector3(3,5,-4)}){var l=new GameObject("Light").AddComponent<Light>();l.type=LightType.Directional;l.intensity=1;l.transform.position=pos;l.transform.LookAt(Vector3.zero);l.shadows=LightShadows.None;}
 }
 public async void Init(string json){try{config=JsonUtility.FromJson<Config>(json);var arena=await Load("RoyalArena",false);arena.transform.localScale=Vector3.one;arena.transform.rotation=Quaternion.Euler(0,-.72f*Mathf.Rad2Deg,0); // arena transform is shared with the Three.js adapter
  for(int i=0;i<6;i++){var h=config.roster[i];var obj=actors[i]=await Load(h.file,true);var renderers=obj.GetComponentsInChildren<Renderer>();Bounds b=renderers[0].bounds;foreach(var r in renderers)b.Encapsulate(r.bounds);float scale=h.height/b.size.y;obj.transform.localScale=Vector3.one*scale;obj.transform.position=new Vector3(i<3?-2.2f:2.2f,-b.min.y*scale,(i%3-1)*3.6f);obj.transform.rotation=Quaternion.Euler(0,i<3?90:-90,0);animators[i]=obj.GetComponentInChildren<Animation>();if(animators[i])animators[i].Stop();}
  effects=gameObject.AddComponent<BenchmarkEffects>();await effects.Load(config.effects);ready=true;KRReady();
 }catch(Exception e){Debug.LogException(e);KRError(e.Message);}}
 async System.Threading.Tasks.Task<GameObject> Load(string file,bool animate){var gltf=new GltfImport();imports.Add(gltf);if(!await gltf.Load(config.baseUrl+file+".glb",new ImportSettings{AnimationMethod=animate?AnimationMethod.Legacy:AnimationMethod.None}))throw new Exception("Cannot load "+file);var go=new GameObject(file);if(!await gltf.InstantiateMainSceneAsync(go.transform))throw new Exception("Cannot instantiate "+file);return go;}
 public void State(string json){snapshot=JsonUtility.FromJson<Snapshot>(json);received=Time.realtimeSinceStartup;if(snapshot.events!=null)foreach(var e in snapshot.events){if(e.id<=lastEvent)continue;lastEvent=e.id;if(e.type=="action"&&e.presentationSkill||e.type=="skill"&&!e.manual)effects.StartRun(e.actor,e.target,config.roster[e.actor],e.time,e.type=="skill");}}
 public void Viewport(string json){var v=JsonUtility.FromJson<View>(json);yaw=v.yaw;zoom=v.zoom;if(v.width>0&&v.height>0)Screen.SetResolution(v.width,v.height,false);}
 void LateUpdate(){if(!ready)return;float t=snapshot==null?0:snapshot.time+Mathf.Min(.1f,Time.realtimeSinceStartup-received);
  if(snapshot?.players!=null)for(int i=0;i<6;i++){var p=snapshot.players[i];var obj=actors[i];obj.transform.position=new Vector3(p.x,obj.transform.position.y,p.z);var a=p.action;var h=config.roster[i];string clip=p.hp<=0?"Defeat":a==null?"Waiting":a.presentationSkill?h.clip:a.critical?h.basic.critical:h.basic.attack;var anim=animators[i];if(anim&&anim[clip]!=null){anim.Stop();var state=anim[clip];state.enabled=true;state.weight=1;state.time=a==null?0:Mathf.Min(state.length,Mathf.Max(0,t-a.time)*(a.presentationSkill?h.config.rate:h.attackDuration/(2f/1.75f)));anim.Sample();state.enabled=false;}}
  float radius=(Screen.width<Screen.height?34.65f:26.17f)*zoom;cameraView.transform.position=new Vector3(Mathf.Sin(yaw)*radius,Screen.width<Screen.height?21:16,Mathf.Cos(yaw)*radius);cameraView.transform.LookAt(new Vector3(.6f,1.7f,0));effects.Draw(t,actors,cameraView);KRFrame(Time.unscaledDeltaTime);
 }
 void OnDestroy(){foreach(var i in imports)i.Dispose();}
}
