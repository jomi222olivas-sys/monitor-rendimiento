use serde::Serialize;
use std::sync::Mutex;
use sysinfo::{Components, Networks, System};
use tauri::State;

struct AppState {
    sys: Mutex<System>,
    networks: Mutex<Networks>,
}

#[derive(Serialize)]
struct CpuStats {
    global_usage: f32,
    per_core: Vec<f32>,
}

#[derive(Serialize)]
struct MemStats {
    total: u64,
    used: u64,
    free: u64,
    swap_total: u64,
    swap_used: u64,
}

#[derive(Serialize)]
struct NetInterface {
    name: String,
    received: u64,
    transmitted: u64,
}

#[derive(Serialize)]
struct TempReading {
    label: String,
    temperature: f32,
}

#[derive(Serialize)]
struct SystemStats {
    cpu: CpuStats,
    memory: MemStats,
    network: Vec<NetInterface>,
    temperatures: Vec<TempReading>,
}

#[tauri::command]
fn get_system_stats(state: State<AppState>) -> SystemStats {
    let mut sys = state.sys.lock().unwrap();
    let mut networks = state.networks.lock().unwrap();

    sys.refresh_cpu_usage();
    sys.refresh_memory();
    networks.refresh();

    let global_usage = sys.global_cpu_usage();
    let per_core: Vec<f32> = sys.cpus().iter().map(|c| c.cpu_usage()).collect();
    let cpu = CpuStats { global_usage, per_core };

    let memory = MemStats {
        total: sys.total_memory(),
        used: sys.used_memory(),
        free: sys.free_memory(),
        swap_total: sys.total_swap(),
        swap_used: sys.used_swap(),
    };

    let network: Vec<NetInterface> = networks
        .iter()
        .map(|(name, data)| NetInterface {
            name: name.clone(),
            received: data.received(),
            transmitted: data.transmitted(),
        })
        .collect();

    let components = Components::new_with_refreshed_list();
    let temperatures: Vec<TempReading> = components
        .iter()
        .map(|c| TempReading {
            label: c.label().to_string(),
            temperature: c.temperature(),
        })
        .collect();

    SystemStats { cpu, memory, network, temperatures }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let sys = System::new_all();
    let networks = Networks::new_with_refreshed_list();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState {
            sys: Mutex::new(sys),
            networks: Mutex::new(networks),
        })
        .invoke_handler(tauri::generate_handler![get_system_stats])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
