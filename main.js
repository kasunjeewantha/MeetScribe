/**
 * WHISPER TRANSCRIBER - Electron Main Process
 * 
 * SETUP INSTRUCTIONS:
 * 1. Install dependencies:
 *    npm install
 * 
 * 2. Create a .env file in the root directory and add your OpenAI API key:
 *    OPENAI_API_KEY=your_openai_api_key_here
 * 
 * 3. Start the application:
 *    npm start
 * 
 * This file handles the main Electron process, including window creation
 * and IPC communication with the renderer process.
 */

const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { WaveFile } = require('wavefile');
const express = require('express');
const { exec } = require('child_process');
require('dotenv').config();

let mainWindow;
let whisperPipeline = null;

// Teams auto-recording state
let teamsMonitorInterval = null;
let isInTeamsCall = false;
let isAutoRecordingEnabled = false;
let isCurrentlyRecording = false;
let callDetectionStartTime = null; // Track when call was first detected
const CALL_DETECTION_THRESHOLD = 5000; // Require 5 seconds of consistent detection

// HTTP Server for n8n integration
const expressApp = express();
expressApp.use(express.json());

// Endpoint for n8n to start recording
expressApp.post('/start-recording', (req, res) => {
  console.log('HTTP API: Start recording request received from n8n:', req.body);
  
  if (!mainWindow) {
    return res.status(400).json({ 
      success: false, 
      error: 'App window not available' 
    });
  }
  
  // Send command to renderer process
  mainWindow.webContents.send('remote-start-recording', req.body);
  
  res.json({ 
    success: true, 
    message: 'Recording started',
    timestamp: new Date().toISOString()
  });
});

// Endpoint for n8n to stop recording
expressApp.post('/stop-recording', (req, res) => {
  console.log('HTTP API: Stop recording request received from n8n');
  
  if (!mainWindow) {
    return res.status(400).json({ 
      success: false, 
      error: 'App window not available' 
    });
  }
  
  // Send command to renderer process
  mainWindow.webContents.send('remote-stop-recording');
  
  res.json({ 
    success: true, 
    message: 'Recording stopped',
    timestamp: new Date().toISOString()
  });
});

// Status endpoint to check if app is running
expressApp.get('/status', (req, res) => {
  res.json({
    success: true,
    status: 'running',
    window: mainWindow ? 'active' : 'inactive',
    timestamp: new Date().toISOString()
  });
});

// Endpoint to get list of recordings
expressApp.get('/recordings', (req, res) => {
  const recordingsDir = path.join(__dirname, 'recordings');
  
  if (!fs.existsSync(recordingsDir)) {
    return res.json({ success: true, recordings: [] });
  }
  
  const files = fs.readdirSync(recordingsDir)
    .filter(file => file.endsWith('.wav'))
    .map(file => ({
      filename: file,
      path: path.join(recordingsDir, file),
      size: fs.statSync(path.join(recordingsDir, file)).size,
      created: fs.statSync(path.join(recordingsDir, file)).birthtime
    }));
  
  res.json({ success: true, recordings: files });
});

// Start HTTP server
const HTTP_PORT = process.env.HTTP_PORT || 3000;
expressApp.listen(HTTP_PORT, () => {
  console.log(`HTTP API server listening on port ${HTTP_PORT}`);
  console.log(`Available endpoints:`);
  console.log(`  POST http://localhost:${HTTP_PORT}/start-recording`);
  console.log(`  POST http://localhost:${HTTP_PORT}/stop-recording`);
  console.log(`  GET  http://localhost:${HTTP_PORT}/status`);
  console.log(`  GET  http://localhost:${HTTP_PORT}/recordings`);
});

// Teams Call Detection Functions - Multi-Method Approach
function checkTeamsCallStatus() {
  return new Promise((resolve) => {
    // Method: Window Title Analysis (most reliable for detecting active meetings)
    const script = `
      tell application "System Events"
        set teamsRunning to false
        set inCall to false
        set meetingIndicators to 0
        
        -- Check all possible Teams process names
        set teamsProcesses to {"Microsoft Teams", "Microsoft Teams (work or school)", "Microsoft Teams classic"}
        repeat with processName in teamsProcesses
          if exists process processName then
            set teamsRunning to true
            
            try
              set windowTitles to name of windows of process processName
              repeat with windowTitle in windowTitles
                set titleText to windowTitle as string
                
                -- Strong meeting indicators (high confidence)
                if titleText contains "Meeting in progress" or ¬
                   titleText contains "Teams meeting" or ¬
                   titleText contains " | Microsoft Teams" then
                  set meetingIndicators to meetingIndicators + 3
                end if
                
                -- Medium indicators (meeting-like windows)
                if (titleText contains "Meeting" or titleText contains "Call") and ¬
                   (titleText does not contain "Calendar") and ¬
                   (titleText does not contain "Schedule") then
                  set meetingIndicators to meetingIndicators + 2
                end if
                
                -- Weak indicator (pipe in title often indicates active meeting)
                if titleText contains " | " and ¬
                   length of titleText > 10 then
                  set meetingIndicators to meetingIndicators + 1
                end if
              end repeat
            end try
            
            exit repeat
          end if
        end repeat
        
        -- Require at least 2 confidence points to confirm call
        if meetingIndicators >= 2 then
          set inCall to true
        end if
        
        return {teamsRunning:teamsRunning, inCall:inCall, indicators:meetingIndicators}
      end tell
    `;
    
    exec(`osascript -e '${script.replace(/'/g, "'\\''")}'`, (error, stdout, stderr) => {
      if (error) {
        console.log('⚠️  AppleScript detection failed, using fallback');
        // Fallback to simple process check
        exec('ps aux | grep -E "(Microsoft Teams|Teams\\.app)" | grep -v grep', (err2, stdout2) => {
          const teamsRunning = !err2 && stdout2 && stdout2.length > 0;
          resolve({ teamsRunning, inCall: false, method: 'fallback', confidence: 0 });
        });
        return;
      }
      
      try {
        const result = stdout.trim();
        const teamsRunning = result.includes('teamsRunning:true');
        const inCall = result.includes('inCall:true');
        
        // Extract confidence score
        const indicatorsMatch = result.match(/indicators:(\d+)/);
        const indicators = indicatorsMatch ? parseInt(indicatorsMatch[1]) : 0;
        
        console.log(`📊 Teams=${teamsRunning}, InCall=${inCall}, Confidence=${indicators}/3`);
        
        resolve({ 
          teamsRunning, 
          inCall, 
          method: 'window-analysis',
          confidence: indicators
        });
      } catch (e) {
        console.error('❌ Parse error:', e);
        resolve({ teamsRunning: false, inCall: false, method: 'parse-error', confidence: 0 });
      }
    });
  });
}

function startTeamsMonitoring() {
  if (teamsMonitorInterval) {
    console.log('Teams monitoring already running');
    return;
  }
  
  console.log('═══════════════════════════════════════════════════════');
  console.log('🎯 Teams Auto-Recording: STARTED');
  console.log('📊 Method: Window Title Analysis + 5s Confirmation');
  console.log('⏱️  Check Interval: Every 3 seconds');
  console.log('═══════════════════════════════════════════════════════');
  
  teamsMonitorInterval = setInterval(async () => {
    try {
      if (!isAutoRecordingEnabled) {
        return;
      }
      
      const status = await checkTeamsCallStatus();
      
      // Update UI with Teams status
      if (mainWindow) {
        mainWindow.webContents.send('teams-status-update', {
          teamsRunning: status.teamsRunning,
          inCall: status.inCall,
          autoRecordingEnabled: isAutoRecordingEnabled
        });
      }
      
      // Call detected - use 5s threshold to avoid false positives
      if (status.inCall && !isInTeamsCall) {
        if (!callDetectionStartTime) {
          // First detection
          callDetectionStartTime = Date.now();
          console.log('⚠️  Possible call detected, confirming... (0s/5s)');
          console.log(`   Method: ${status.method}, Confidence: ${status.confidence}`);
        } else {
          // Check if threshold met
          const detectionDuration = Date.now() - callDetectionStartTime;
          const secondsElapsed = Math.floor(detectionDuration / 1000);
          
          if (detectionDuration >= CALL_DETECTION_THRESHOLD) {
            // Confirmed call!
            console.log('═══════════════════════════════════════════════════════');
            console.log('✅ TEAMS CALL CONFIRMED! Starting recording...');
            console.log(`   Detection: ${status.method}`);
            console.log(`   Confidence: ${status.confidence}/3`);
            console.log(`   Verified for: ${secondsElapsed} seconds`);
            console.log('═══════════════════════════════════════════════════════');
            
            isInTeamsCall = true;
            callDetectionStartTime = null;
            
            if (!isCurrentlyRecording && mainWindow) {
              mainWindow.webContents.send('remote-start-recording', {
                source: 'teams-auto',
                method: status.method,
                confidence: status.confidence,
                timestamp: new Date().toISOString()
              });
              isCurrentlyRecording = true;
            }
          } else {
            console.log(`⏳ Confirming... (${secondsElapsed}s/5s) [Confidence: ${status.confidence}]`);
          }
        }
      }
      
      // Call not detected - reset threshold
      if (!status.inCall && callDetectionStartTime) {
        const detectionDuration = Date.now() - callDetectionStartTime;
        console.log(`❌ Call signal lost after ${Math.floor(detectionDuration/1000)}s - resetting`);
        callDetectionStartTime = null;
      }
      
      // Call ended
      if (!status.inCall && isInTeamsCall) {
        console.log('═══════════════════════════════════════════════════════');
        console.log('🔴 Teams call ENDED - Stopping recording');
        console.log('═══════════════════════════════════════════════════════');
        
        isInTeamsCall = false;
        callDetectionStartTime = null;
        
        if (isCurrentlyRecording && mainWindow) {
          mainWindow.webContents.send('remote-stop-recording');
          isCurrentlyRecording = false;
        }
      }
    } catch (error) {
      console.error('❌ Error in Teams monitoring:', error);
    }
  }, 3000); // Check every 3 seconds
  
  // Do an immediate check
  console.log('Running initial Teams status check...');
  checkTeamsCallStatus().then(status => {
    console.log(`Initial status: Teams=${status.teamsRunning}, InCall=${status.inCall}`);
    if (mainWindow) {
      mainWindow.webContents.send('teams-status-update', {
        teamsRunning: status.teamsRunning,
        inCall: status.inCall,
        autoRecordingEnabled: isAutoRecordingEnabled
      });
    }
  }).catch(error => {
    console.error('❌ Error in initial Teams check:', error);
  });
}

function stopTeamsMonitoring() {
  if (teamsMonitorInterval) {
    clearInterval(teamsMonitorInterval);
    teamsMonitorInterval = null;
    callDetectionStartTime = null;
    console.log('═══════════════════════════════════════════════════════');
    console.log('🛑 Teams auto-recording: Monitoring STOPPED');
    console.log('═══════════════════════════════════════════════════════');
  }
}

// Initialize Whisper pipeline (lazy loading with dynamic import)
async function getWhisperPipeline() {
  if (!whisperPipeline) {
    console.log('Main process: Initializing Whisper model...');
    const { pipeline } = await import('@xenova/transformers');
    whisperPipeline = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en');
    console.log('Main process: Whisper model loaded!');
  }
  return whisperPipeline;
}

// Read and process audio file for Whisper
async function readAudioFile(filePath) {
  const audioData = fs.readFileSync(filePath);
  const wav = new WaveFile(audioData);
  
  // Convert to 16kHz mono if needed (Whisper requirement)
  if (wav.fmt.sampleRate !== 16000) {
    wav.toSampleRate(16000);
  }
  
  // Get the samples
  const samples = wav.getSamples();
  
  let audioSamples;
  
  // Convert to mono if stereo
  if (Array.isArray(samples) && samples.length > 1) {
    // Stereo - mix to mono by averaging channels
    const length = samples[0].length;
    audioSamples = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      let sum = 0;
      for (let ch = 0; ch < samples.length; ch++) {
        sum += samples[ch][i];
      }
      audioSamples[i] = sum / samples.length;
    }
  } else if (Array.isArray(samples)) {
    // Already mono, but in array
    audioSamples = new Float32Array(samples[0]);
  } else {
    // Direct samples
    audioSamples = new Float32Array(samples);
  }
  
  // Normalize to [-1, 1] range if needed
  // WaveFile returns normalized floats, but let's ensure it
  let maxVal = 0;
  for (let i = 0; i < audioSamples.length; i++) {
    const absVal = Math.abs(audioSamples[i]);
    if (absVal > maxVal) {
      maxVal = absVal;
    }
  }
  
  if (maxVal > 1.0) {
    for (let i = 0; i < audioSamples.length; i++) {
      audioSamples[i] = audioSamples[i] / maxVal;
    }
  }
  
  console.log('Main process: Audio samples:', audioSamples.length, 'samples');
  console.log('Main process: Sample rate: 16000 Hz');
  console.log('Main process: Max amplitude:', maxVal);
  console.log('Main process: First few samples:', audioSamples.slice(0, 10));
  
  return audioSamples;
}

/**
 * Create the main application window
 * Uses modern Electron security practices:
 * - contextIsolation: true (isolates preload script context)
 * - nodeIntegration: false (prevents Node.js access in renderer)
 * - preload script for safe IPC communication
 */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 900,
    height: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,  // Enable context isolation for security
      nodeIntegration: false    // Disable Node.js integration in renderer
    }
  });

  // Load the main HTML file
  mainWindow.loadFile('index.html');

  // Open DevTools in development mode
  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }

  // Log when page finishes loading
  mainWindow.webContents.on('did-finish-load', () => {
    console.log('Main process: Page finished loading');
  });
}

// Create window when Electron is ready
app.whenReady().then(() => {
  console.log('Main process: App is ready');
  createWindow();
  console.log('Main process: Window created, IPC handlers registered');

  // On macOS, re-create window when dock icon is clicked and no windows are open
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Quit when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

/**
 * IPC Handler: toggle-auto-recording
 * Enables or disables automatic Teams call recording
 */
ipcMain.handle('toggle-auto-recording', async (event, enabled) => {
  console.log('═══════════════════════════════════════════════════════');
  console.log('🎯 TOGGLE AUTO-RECORDING:', enabled ? 'ENABLED' : 'DISABLED');
  console.log('═══════════════════════════════════════════════════════');
  
  isAutoRecordingEnabled = enabled;
  
  if (enabled) {
    startTeamsMonitoring();
  } else {
    stopTeamsMonitoring();
  }
  
  return {
    success: true,
    enabled: isAutoRecordingEnabled
  };
});

/**
 * IPC Handler: get-auto-recording-status
 * Returns the current state of auto-recording
 */
ipcMain.handle('get-auto-recording-status', async () => {
  return {
    enabled: isAutoRecordingEnabled,
    inCall: isInTeamsCall,
    recording: isCurrentlyRecording
  };
});

/**
 * IPC Handler: notify-recording-state
 * Called by renderer to notify when recording state changes
 */
ipcMain.handle('notify-recording-state', async (event, isRecording) => {
  isCurrentlyRecording = isRecording;
  console.log('Main process: Recording state updated:', isRecording);
  return { success: true };
});

/**
 * IPC Handler: choose-file
 * Opens a native file dialog to let the user select an audio file
 * Returns: file path string or null if user cancels
 */
ipcMain.handle('choose-file', async () => {
  console.log('Main process: choose-file IPC handler called');
  
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: [
        { name: 'Audio Files', extensions: ['mp3', 'wav', 'm4a', 'mp4', 'mpeg', 'mpga', 'webm'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });

    console.log('Main process: dialog result:', result);

    // Return null if user cancels the dialog
    if (result.canceled) {
      console.log('Main process: User canceled dialog');
      return null;
    }

    // Return the selected file path
    console.log('Main process: File selected:', result.filePaths[0]);
    return result.filePaths[0];
  } catch (error) {
    console.error('Main process: Error in choose-file handler:', error);
    throw error;
  }
});

/**
 * IPC Handler: save-recording
 * Saves recorded audio from renderer to project folder
 * 
 * @param {Array} audioData - Array of bytes from recorded audio (WAV format)
 * @returns {string} - Path to saved WAV file
 */
ipcMain.handle('save-recording', async (event, audioData) => {
  console.log('Main process: save-recording IPC handler called');
  
  try {
    // Create recordings directory if it doesn't exist
    const recordingsDir = path.join(__dirname, 'recordings');
    if (!fs.existsSync(recordingsDir)) {
      fs.mkdirSync(recordingsDir, { recursive: true });
      console.log('Main process: Created recordings directory');
    }

    // Generate unique filename with timestamp
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const wavPath = path.join(recordingsDir, `recording-${timestamp}.wav`);

    // Save WAV file
    const buffer = Buffer.from(audioData);
    fs.writeFileSync(wavPath, buffer);
    console.log('Main process: WAV file saved:', wavPath);
    console.log('Main process: Recording saved successfully:', wavPath);
    
    return wavPath;

  } catch (error) {
    console.error('Main process: Error saving recording:', error);
    throw error;
  }
});

/**
 * IPC Handler: transcribe-audio
 * Transcribes audio file using LOCAL Whisper model (no internet required!)
 * 
 * @param {string} filePath - Path to the audio file to transcribe
 * @returns {Object} - { success: boolean, text?: string, error?: string }
 */
ipcMain.handle('transcribe-audio', async (event, filePath) => {
  console.log('Main process: transcribe-audio IPC handler called with:', filePath);
  try {
    // Verify file exists
    if (!fs.existsSync(filePath)) {
      throw new Error('File not found');
    }

    // Check file size
    const stats = fs.statSync(filePath);
    const fileSizeInMB = stats.size / (1024 * 1024);
    
    if (fileSizeInMB > 25) {
      throw new Error('File size exceeds 25MB limit. Please use a smaller file.');
    }

    const fileName = path.basename(filePath);
    console.log('Main process: Transcribing locally...', fileName);
    console.log('Main process: File size:', fileSizeInMB.toFixed(2), 'MB');

    // Get or initialize the Whisper pipeline
    // On first run, model will be downloaded automatically
    const transcriber = await getWhisperPipeline();
    
    console.log('Main process: Reading and processing audio file...');
    
    // Read and process the audio file
    const audioData = await readAudioFile(filePath);
    
    console.log('Main process: Running transcription...');
    
    // Transcribe the audio data
    const result = await transcriber(audioData, {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: false
    });
    
    console.log('Main process: Transcription successful!');
    console.log('Main process: Result structure:', JSON.stringify(result, null, 2));

    // Extract text from result - the result is directly the text string
    let transcriptionText;
    if (typeof result === 'string') {
      transcriptionText = result;
    } else if (result && typeof result === 'object') {
      // Try different possible properties
      transcriptionText = result.text || result.transcription || result.output || JSON.stringify(result);
    } else {
      transcriptionText = 'Transcription completed but no text was extracted.';
    }
    
    console.log('Main process: Extracted text:', transcriptionText);

    // Return successful transcription
    return {
      success: true,
      text: transcriptionText
    };

  } catch (error) {
    // Log error for debugging
    console.error('Transcription error:', error);
    
    // Provide more helpful error messages
    let errorMessage = error.message || 'An error occurred during transcription';
    
    if (error.message?.includes('model') || error.message?.includes('download')) {
      errorMessage = 'Model download failed. Please check your internet connection and try again.\n' +
                    'The Whisper model needs to be downloaded once (about 75MB for tiny.en model).';
    } else if (error.message?.includes('audio') || error.message?.includes('decode')) {
      errorMessage = 'Failed to process audio file. Please ensure the file is a valid audio format.';
    }
    
    // Return error to renderer
    return {
      success: false,
      error: errorMessage
    };
  }
});

