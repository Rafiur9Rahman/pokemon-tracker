use tauri::Manager;
use serde::{Serialize, Deserialize};
use std::{fs, io::Write, path::Path, sync::Mutex};
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
struct Collection { version:u32, caught:Vec<u32>, updated_at:String }
fn validate(data:&Collection)->Result<(),String>{
 if data.version!=1 || data.caught.len()>1025 || data.caught.iter().any(|id|*id<1||*id>1025) || data.caught.iter().collect::<std::collections::HashSet<_>>().len()!=data.caught.len() {return Err("Invalid collection".into());} Ok(())
}
#[derive(Serialize)]
struct Loaded {data:Option<Collection>,recovered:bool}

// The file handling lives apart from the commands so it can be exercised
// against a temporary directory. A save the tests never run is a save nobody
// has run.
fn load_from(dir:&Path)->Result<Loaded,String>{
 let main=dir.join("collection.json");let backup=dir.join("collection.backup.json");
 if !main.exists()&&!backup.exists(){return Ok(Loaded{data:None,recovered:false});}
 for (path,recovered) in [(main,false),(backup,true)] {if let Ok(raw)=fs::read(path){if let Ok(data)=serde_json::from_slice::<Collection>(&raw){if validate(&data).is_ok(){return Ok(Loaded{data:Some(data),recovered});}}}}
 Err("The save and backup could not be read. Existing files have been preserved.".into())
}
fn save_to(dir:&Path,data:&Collection)->Result<(),String>{
 validate(data)?;
 fs::create_dir_all(dir).map_err(|e|e.to_string())?;
 let main=dir.join("collection.json");let backup=dir.join("collection.backup.json");let temp=dir.join("collection.tmp");
 let bytes=serde_json::to_vec(data).map_err(|e|e.to_string())?;
 let mut file=fs::File::create(&temp).map_err(|e|e.to_string())?;
 file.write_all(&bytes).and_then(|_|file.sync_all()).map_err(|e|e.to_string())?;drop(file);
 if main.exists(){
   let valid=fs::read(&main).ok().and_then(|b|serde_json::from_slice::<Collection>(&b).ok()).is_some_and(|d|validate(&d).is_ok());
   if valid {fs::copy(&main,&backup).map_err(|e|e.to_string())?;}
   fs::remove_file(&main).map_err(|e|e.to_string())?;
 }
 fs::rename(&temp,&main).map_err(|e|e.to_string())?;Ok(())
}

#[tauri::command]
fn load_collection(app:tauri::AppHandle,lock:tauri::State<Mutex<()>>)->Result<Loaded,String>{
 let _guard=lock.lock().map_err(|e|e.to_string())?;
 load_from(&app.path().app_data_dir().map_err(|e|e.to_string())?)
}
#[tauri::command]
fn save_collection(app:tauri::AppHandle,data:Collection,lock:tauri::State<Mutex<()>>)->Result<(),String>{
 let _guard=lock.lock().map_err(|e|e.to_string())?;
 save_to(&app.path().app_data_dir().map_err(|e|e.to_string())?,&data)
}
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run(){tauri::Builder::default().manage(Mutex::new(())).invoke_handler(tauri::generate_handler![load_collection,save_collection]).run(tauri::generate_context!()).expect("Could not start Pokemon Tracker");}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir()
            .join(format!("pokemon-tracker-test-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("could not create the test directory");
        dir
    }

    fn collection(caught: &[u32]) -> Collection {
        Collection {
            version: 1,
            caught: caught.to_vec(),
            updated_at: "2026-09-05T12:00:00.000Z".into(),
        }
    }

    #[test]
    fn a_fresh_install_starts_with_no_collection() {
        let dir = scratch("fresh");
        let loaded = load_from(&dir).expect("a missing save is not an error");
        assert!(loaded.data.is_none());
        assert!(!loaded.recovered);
    }

    #[test]
    fn saving_then_loading_returns_the_same_collection() {
        let dir = scratch("round-trip");
        let saved = collection(&[1, 4, 7, 1025]);
        save_to(&dir, &saved).expect("the save should succeed");
        let loaded = load_from(&dir).expect("the load should succeed");
        assert_eq!(loaded.data.as_ref(), Some(&saved));
        assert!(!loaded.recovered);
    }

    #[test]
    fn the_previous_save_is_kept_as_a_backup() {
        let dir = scratch("backup");
        save_to(&dir, &collection(&[1])).unwrap();
        save_to(&dir, &collection(&[1, 2])).unwrap();
        let backup: Collection =
            serde_json::from_slice(&fs::read(dir.join("collection.backup.json")).unwrap()).unwrap();
        assert_eq!(backup.caught, vec![1]);
        assert_eq!(load_from(&dir).unwrap().data.unwrap().caught, vec![1, 2]);
    }

    #[test]
    fn an_unreadable_save_recovers_from_the_backup() {
        let dir = scratch("recover");
        save_to(&dir, &collection(&[1])).unwrap();
        save_to(&dir, &collection(&[1, 2])).unwrap();
        fs::write(dir.join("collection.json"), b"{ not json").unwrap();
        let loaded = load_from(&dir).expect("the backup should still load");
        assert_eq!(loaded.data.unwrap().caught, vec![1]);
        assert!(loaded.recovered, "the caller must be told it fell back");
    }

    #[test]
    fn an_unreadable_save_with_no_backup_preserves_the_file() {
        let dir = scratch("no-backup");
        fs::write(dir.join("collection.json"), b"{ not json").unwrap();
        assert!(load_from(&dir).is_err());
        assert!(
            dir.join("collection.json").exists(),
            "a failed load must never delete the user's file"
        );
    }

    #[test]
    fn corrupt_saves_are_refused_rather_than_stored() {
        let dir = scratch("refuse");
        for bad in [
            Collection { version: 2, ..collection(&[1]) },
            collection(&[0]),
            collection(&[1026]),
            collection(&[5, 5]),
        ] {
            assert!(save_to(&dir, &bad).is_err(), "{bad:?} should be refused");
        }
        assert!(load_from(&dir).unwrap().data.is_none());
    }

    #[test]
    fn a_refused_save_leaves_the_existing_collection_alone() {
        let dir = scratch("refuse-keeps");
        save_to(&dir, &collection(&[1, 2, 3])).unwrap();
        assert!(save_to(&dir, &collection(&[9999])).is_err());
        assert_eq!(load_from(&dir).unwrap().data.unwrap().caught, vec![1, 2, 3]);
    }

    #[test]
    fn no_temporary_file_survives_a_save() {
        let dir = scratch("temp");
        save_to(&dir, &collection(&[1])).unwrap();
        assert!(!dir.join("collection.tmp").exists());
    }
}
