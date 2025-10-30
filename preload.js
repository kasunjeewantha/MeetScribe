/**
 * PRELOAD SCRIPT
 * 
 * This script runs in a isolated context between the main process and renderer.
 * It safely exposes specific IPC methods to the renderer without giving access
 * to the entire Node.js/Electron API (security best practice).
 */

const { contextBridge, ipcRenderer } = require('electron');

/**
 * Expose a safe API to the renderer process via window.electronAPI
 * The renderer can call these methods without direct access to ipcRenderer
 */
contextBridge.exposeInMainWorld('electronAPI', {
  // Opens file dialog and returns selected file path (or null if canceled)
  chooseFile: () => ipcRenderer.invoke('choose-file'),
  
  // Sends audio file to OpenAI Whisper and returns transcription
  transcribeAudio: (filePath) => ipcRenderer.invoke('transcribe-audio', filePath),
  
  // Saves recorded audio to project folder and returns file path
  saveRecording: (audioData) => ipcRenderer.invoke('save-recording', audioData),
  
  // Listen for remote recording commands (from n8n or Teams auto-recording)
  onRemoteStartRecording: (callback) => ipcRenderer.on('remote-start-recording', (event, data) => callback(data)),
  onRemoteStopRecording: (callback) => ipcRenderer.on('remote-stop-recording', () => callback()),
  
  // Teams auto-recording controls
  toggleAutoRecording: (enabled) => ipcRenderer.invoke('toggle-auto-recording', enabled),
  getAutoRecordingStatus: () => ipcRenderer.invoke('get-auto-recording-status'),
  notifyRecordingState: (isRecording) => ipcRenderer.invoke('notify-recording-state', isRecording),
  onTeamsStatusUpdate: (callback) => ipcRenderer.on('teams-status-update', (event, status) => callback(status))
});

