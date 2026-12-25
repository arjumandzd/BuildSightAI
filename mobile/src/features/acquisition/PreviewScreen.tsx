import {useState} from 'react'
import type {Fields,Scan} from '../../types/scan'
import {ScanInfoCard,type Stats} from './ScanInfoCard'
import {useScanUpload} from './useScanUpload'
export function PreviewScreen({base,file,fields,scan,done,lock}:{base:string;file?:File;fields:Fields;scan?:Scan;done:(s:Scan)=>void;lock:(b:boolean)=>void}){
const [info,setInfo]=useState<Stats|undefined>(scan)
const {upload,progress,error,cancel}=useScanUpload()
return <><h1>{scan?'Uploaded scan':'Review scan'}</h1>
<p>{(scan||fields).building_id} · {(scan||fields).scan_name} · {(scan||fields).source_up_axis} up source</p>
{info&&<ScanInfoCard info={info}/>}
{error&&<p role="alert">{error}</p>}
{file&&(progress===null?<button onClick={()=>{lock(true);void upload(base,file,fields,done).finally(()=>lock(false))}}>{error?'Retry upload':'Upload scan'}</button>:<><progress max="100" value={progress}/><p>{progress===100?'Validating scan…':progress+'% uploaded'}</p><button onClick={cancel}>Cancel upload</button></>)}
</>}
