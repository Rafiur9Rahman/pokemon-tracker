use tauri::Manager;
use serde::{Serialize, Deserialize};
use std::{fs, io::Write, sync::Mutex};
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Collection { version:u32, caught:Vec<u32>, updated_at:String }
fn validate(data:&Collection)->Result<(),String>{
 if data.version!=1 || data.caught.len()>1025 || data.caught.iter().any(|id|*id<1||*id>1025) || data.caught.iter().collect::<std::collections::HashSet<_>>().len()!=data.caught.len() {return Err("Invalid collection".into());} Ok(())
}
#[derive(Serialize)]
struct Loaded {data:Option<Collection>,recovered:bool}
#[tauri::command]
fn load_collection(app:tauri::AppHandle,lock:tauri::State<Mutex<()>>)->Result<Loaded,String>{
 let _guard=lock.lock().map_err(|e|e.to_string())?;
 let dir=app.path().app_data_dir().map_err(|e|e.to_string())?;
 let main=dir.join("collection.json");let backup=dir.join("collection.backup.json");
 if !main.exists()&&!backup.exists(){return Ok(Loaded{data:None,recovered:false});}
 for (path,recovered) in [(main,false),(backup,true)] {if let Ok(raw)=fs::read(path){if let Ok(data)=serde_json::from_slice::<Collection>(&raw){if validate(&data).is_ok(){return Ok(Loaded{data:Some(data),recovered});}}}}
 Err("The save and backup could not be read. Existing files have been preserved.".into())
}
#[tauri::command]
fn save_collection(app:tauri::AppHandle,data:Collection,lock:tauri::State<Mutex<()>>)->Result<(),String>{
 let _guard=lock.lock().map_err(|e|e.to_string())?;validate(&data)?;
 let dir=app.path().app_data_dir().map_err(|e|e.to_string())?;
 fs::create_dir_all(&dir).map_err(|e|e.to_string())?;
 let main=dir.join("collection.json");let backup=dir.join("collection.backup.json");let temp=dir.join("collection.tmp");
 let bytes=serde_json::to_vec(&data).map_err(|e|e.to_string())?;
 let mut file=fs::File::create(&temp).map_err(|e|e.to_string())?;
 file.write_all(&bytes).and_then(|_|file.sync_all()).map_err(|e|e.to_string())?;drop(file);
 if main.exists(){
   let valid=fs::read(&main).ok().and_then(|b|serde_json::from_slice::<Collection>(&b).ok()).is_some_and(|d|validate(&d).is_ok());
   if valid {fs::copy(&main,&backup).map_err(|e|e.to_string())?;}
   fs::remove_file(&main).map_err(|e|e.to_string())?;
 }
 fs::rename(&temp,&main).map_err(|e|e.to_string())?;Ok(())
}
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run(){tauri::Builder::default().manage(Mutex::new(())).invoke_handler(tauri::generate_handler![load_collection,save_collection]).run(tauri::generate_context!()).expect("Could not start Pokemon Tracker");}
