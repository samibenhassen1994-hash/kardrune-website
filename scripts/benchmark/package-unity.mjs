import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root='benchmarks/unity/Build/',manifest={};
for(const [key,file]of [['loader','unity.loader.js'],['dataUrl','unity.data.gz'],['frameworkUrl','unity.framework.js.gz'],['codeUrl','unity.wasm.gz']]){
 const hash=createHash('sha256').update(readFileSync(root+file)).digest('hex').slice(0,12);
 const output=file.replace(/\.(gz|js)$/,'')+'-'+hash+(key==='loader'?'.js':'.bin');
 copyFileSync(root+file,root+output);manifest[key]='./unity/Build/'+output;
}
writeFileSync('benchmarks/unity-build.json',JSON.stringify(manifest,null,2)+'\n');
