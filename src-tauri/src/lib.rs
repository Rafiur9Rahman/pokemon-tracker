use tauri::Manager;
use serde::{Serialize, Deserialize};
use std::{collections::HashMap, fs, io::Write, path::Path, sync::Mutex};
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
struct Entry { c:bool, t:f64 }
// Version 1 saves are still on disk from earlier builds, so both shapes have to
// load. Only version 2 is ever written; upgrading is the frontend's job, which
// keeps one copy of the migration rather than two that can drift apart.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(untagged)]
enum Collection {
 V2 { version:u32, entries:HashMap<String,Entry>, #[serde(rename="updatedAt")] updated_at:String },
 V1 { version:u32, caught:Vec<u32>, #[serde(rename="updatedAt")] updated_at:String },
}
fn validate(data:&Collection)->Result<(),String>{
 let ok = match data {
  Collection::V2 { version, entries, .. } =>
   *version==2 && entries.len()<=1025 && entries.iter().all(|(id,e)|
    matches!(id.parse::<u32>(), Ok(n) if (1..=1025).contains(&n)) && e.t.is_finite()),
  Collection::V1 { version, caught, .. } =>
   *version==1 && caught.len()<=1025 && caught.iter().all(|id|(1..=1025).contains(id))
    && caught.iter().collect::<std::collections::HashSet<_>>().len()==caught.len(),
 };
 if ok { Ok(()) } else { Err("Invalid collection".into()) }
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

// A download started by `<a download>` does nothing in the WebView2, and the
// interface used to report success regardless. Writing the file from Rust is
// the only way the desktop app can actually produce a backup.
fn export_to(dir: &Path, data: &Collection, name: &str) -> Result<String, String> {
 validate(data)?;
 if name.is_empty() || name.contains('/') || name.contains('\\') || name.contains(':') {
  return Err("Invalid backup file name.".into());
 }
 fs::create_dir_all(dir).map_err(|e| e.to_string())?;
 let stem = name.strip_suffix(".json").unwrap_or(name);
 let mut path = dir.join(name);
 let mut n = 2;
 // Never overwrite an existing backup: a second export the same day is a new
 // file, not a replacement for the first.
 while path.exists() {
  path = dir.join(format!("{stem} ({n}).json"));
  n += 1;
 }
 let bytes = serde_json::to_vec_pretty(data).map_err(|e| e.to_string())?;
 fs::write(&path, bytes).map_err(|e| e.to_string())?;
 Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
fn export_collection(app:tauri::AppHandle,data:Collection,name:String)->Result<String,String>{
 let dir = app.path().download_dir()
   .or_else(|_| app.path().document_dir())
   .map_err(|e|e.to_string())?;
 export_to(&dir, &data, &name)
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
pub fn run(){tauri::Builder::default().manage(Mutex::new(())).invoke_handler(tauri::generate_handler![load_collection,save_collection,export_collection]).run(tauri::generate_context!()).expect("Could not start Pokemon Tracker");}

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
        Collection::V2 {
            version: 2,
            entries: caught
                .iter()
                .map(|id| (id.to_string(), Entry { c: true, t: 1.0 }))
                .collect(),
            updated_at: "2026-09-05T12:00:00.000Z".into(),
        }
    }

    fn ids(collection: &Collection) -> Vec<u32> {
        let mut found: Vec<u32> = match collection {
            Collection::V2 { entries, .. } => entries
                .iter()
                .filter(|(_, e)| e.c)
                .map(|(id, _)| id.parse().unwrap())
                .collect(),
            Collection::V1 { caught, .. } => caught.clone(),
        };
        found.sort_unstable();
        found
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
        assert_eq!(ids(&backup), vec![1]);
        assert_eq!(ids(&load_from(&dir).unwrap().data.unwrap()), vec![1, 2]);
    }

    #[test]
    fn an_unreadable_save_recovers_from_the_backup() {
        let dir = scratch("recover");
        save_to(&dir, &collection(&[1])).unwrap();
        save_to(&dir, &collection(&[1, 2])).unwrap();
        fs::write(dir.join("collection.json"), b"{ not json").unwrap();
        let loaded = load_from(&dir).expect("the backup should still load");
        assert_eq!(ids(&loaded.data.unwrap()), vec![1]);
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
            Collection::V2 { version: 3, entries: HashMap::new(), updated_at: "x".into() },
            collection(&[0]),
            collection(&[1026]),
            Collection::V1 { version: 1, caught: vec![5, 5], updated_at: "x".into() },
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
        assert_eq!(ids(&load_from(&dir).unwrap().data.unwrap()), vec![1, 2, 3]);
    }

    #[test]
    fn a_version_one_save_from_an_older_build_still_loads() {
        let dir = scratch("v1");
        fs::write(
            dir.join("collection.json"),
            br#"{"version":1,"caught":[1,4],"updatedAt":"2026-09-05T12:00:00.000Z"}"#,
        )
        .unwrap();
        let loaded = load_from(&dir).expect("an older save must not be rejected");
        assert_eq!(ids(&loaded.data.unwrap()), vec![1, 4]);
    }

    #[test]
    fn exporting_writes_a_readable_backup() {
        let dir = scratch("export");
        let path = export_to(&dir, &collection(&[1, 4]), "backup.json").unwrap();
        let written: Collection =
            serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        assert_eq!(ids(&written), vec![1, 4]);
    }

    #[test]
    fn a_second_export_does_not_overwrite_the_first() {
        let dir = scratch("export-twice");
        let first = export_to(&dir, &collection(&[1]), "backup.json").unwrap();
        let second = export_to(&dir, &collection(&[2]), "backup.json").unwrap();
        assert_ne!(first, second, "the second export replaced the first");
        assert!(fs::metadata(&first).is_ok());
        assert!(second.contains("(2)"));
    }

    #[test]
    fn export_refuses_a_name_that_escapes_the_folder() {
        let dir = scratch("export-escape");
        assert!(export_to(&dir, &collection(&[1]), "../escape.json").is_err());
        assert!(export_to(&dir, &collection(&[1]), "").is_err());
    }

    #[test]
    fn export_refuses_an_invalid_collection() {
        let dir = scratch("export-invalid");
        assert!(export_to(&dir, &collection(&[9999]), "backup.json").is_err());
    }

    #[test]
    fn no_temporary_file_survives_a_save() {
        let dir = scratch("temp");
        save_to(&dir, &collection(&[1])).unwrap();
        assert!(!dir.join("collection.tmp").exists());
    }
}
