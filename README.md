# 🎙️ MeetScribe

**Automatically record and transcribe Microsoft Teams meetings with local AI processing** - runs entirely on your device!

![MeetScribe](https://img.shields.io/badge/Electron-App-blue) ![Local AI](https://img.shields.io/badge/Local-Whisper-green) ![Auto Recording](https://img.shields.io/badge/Auto-Record-orange)

## Features

- 🎙️ **Audio to Text**: Convert audio files to text using OpenAI's Whisper model running **locally**
- 🎤 **Audio Recording**: Record audio directly from your microphone and transcribe it
- 🎯 **Auto-Record Teams Calls**: Built-in detection - automatically record when you join a Teams meeting!
- 🤖 **n8n Integration**: Optional HTTP API for advanced automation workflows
- 🔒 **100% Private**: All processing happens on your device - no data sent to cloud servers
- 🚀 **No API Key Required**: Works offline after initial model download
- 📁 **Multiple Formats**: Supports `.mp3`, `.wav`, `.m4a`, `.mp4`, `.mpeg`, `.mpga`, and `.webm`
- 🔒 **Secure**: Built with modern Electron security practices (context isolation, no node integration)
- 🎨 **Modern UI**: Clean, beautiful interface with real-time feedback
- ⚡ **Fast**: Local processing means no network delays

## Prerequisites

- Node.js (v14 or higher)
- npm or yarn
- **No API key needed!** (runs locally)

## Installation

1. **Clone or download this repository**

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **First run - model download:**
   
   On the first transcription, the Whisper model will be automatically downloaded (~140MB for base.en model).
   This only happens once. Subsequent transcriptions will be fast and offline.

## Usage

**Start the application:**
```bash
npm start
```

**How to use:**

**Option 1: Transcribe an existing audio file**
1. Click "Select Audio File" to choose an audio file
2. Click "Transcribe" to convert the audio to text
3. Wait for the transcription to complete (loading indicator will show)
4. The transcribed text will appear in the text area

**Option 2: Record and transcribe audio**
1. Click "🎤 Record Audio" to start recording from your microphone
2. Speak into your microphone
3. Click "⏹ Stop Recording" when finished
4. The recording will be automatically saved to the `recordings/` folder
5. Click "Transcribe" to convert your recording to text

## 🎯 Auto-Record Teams Calls (Built-in)

**The easiest way to automatically record your Teams meetings!**

This app can **automatically detect when you're in a Microsoft Teams call** and start recording - no external tools needed!

### How to Enable Auto-Recording

1. **Start the app:**
   ```bash
   npm start
   ```

2. **Toggle the switch:** At the top of the app, you'll see "🎯 Auto-Record Teams Calls" with a toggle switch. Click it to enable.

3. **Status indicators:**
   - 🟡 **Monitoring (Teams not detected)** - The app is watching for Teams but doesn't see it running yet
   - 🟢 **Teams detected, monitoring for calls...** - Teams is running, waiting for a call to start
   - 🔴 **In Teams call (Auto-recording)** - You're in a call and it's being recorded!

4. **That's it!** The app will automatically:
   - ✅ Start recording when you join a Teams call
   - ✅ Stop recording when you leave the call
   - ✅ Save the recording to the `recordings/` folder
   - ✅ Enable the "Transcribe" button so you can convert it to text

### How It Works

The app monitors your Microsoft Teams process and detects when you're in a call by:
- Checking if Teams is running
- Monitoring window titles for meeting/call indicators
- Detecting the special "|" character in Teams window titles (appears during calls)
- Using CPU usage as a fallback indicator

**Privacy:** All monitoring happens locally on your device. No data is sent anywhere.

### Troubleshooting

**"Teams not detected" but Teams is running:**
- Make sure you're using Microsoft Teams (desktop app)
- Supported: "Microsoft Teams" and "Microsoft Teams (work or school)"
- Browser-based Teams may not be detected

**Recording doesn't start when call begins:**
- Enable auto-recording with the toggle
- Check that microphone permissions are granted
- Try toggling the switch off and on again

**macOS users:** You may need to grant "Accessibility" permissions:
1. Go to System Preferences → Security & Privacy → Privacy → Accessibility
2. Add the Electron app to the allowed list

## 🔗 n8n Integration (Alternative Method)

This app includes an HTTP API that allows external tools like **n8n** to control recording automatically. Perfect for auto-recording Teams meetings!

### Quick Start with n8n

**1. The app automatically starts an HTTP server** on port 3000 when you run it:
```bash
npm start
```

You'll see:
```
HTTP API server listening on port 3000
Available endpoints:
  POST http://localhost:3000/start-recording
  POST http://localhost:3000/stop-recording
  GET  http://localhost:3000/status
  GET  http://localhost:3000/recordings
```

**2. Test the API** (optional):
```bash
# Start recording
curl -X POST http://localhost:3000/start-recording

# Check status
curl http://localhost:3000/status

# Stop recording
curl -X POST http://localhost:3000/stop-recording
```

**3. Set up n8n workflow:**

Install n8n:
```bash
npm install n8n -g
n8n start
```

Import the example workflow:
- Open n8n at `http://localhost:5678`
- Click "Import from File"
- Select `n8n-workflow-example.json` from this project
- Configure Microsoft Graph API credentials (for Teams calendar access)
- Activate the workflow

### How the n8n Integration Works

```
┌─────────────────────────────────────────────────────────────┐
│                    n8n Workflow                              │
│                                                              │
│  1. Check Teams calendar every 2 minutes                    │
│  2. If meeting is starting now:                             │
│     → POST /start-recording to this app                     │
│  3. Wait for meeting duration                               │
│  4. POST /stop-recording to this app                        │
│  5. Recording saved to recordings/ folder                   │
└─────────────────────────────────────────────────────────────┘
```

### Available API Endpoints

#### `POST /start-recording`
Start recording audio from microphone.

**Request:**
```json
{
  "meetingTitle": "Team Standup",
  "meetingId": "abc123",
  "startTime": "2025-10-29T10:00:00Z"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Recording started",
  "timestamp": "2025-10-29T10:00:00Z"
}
```

#### `POST /stop-recording`
Stop the current recording.

**Response:**
```json
{
  "success": true,
  "message": "Recording stopped",
  "timestamp": "2025-10-29T10:15:00Z"
}
```

#### `GET /status`
Check if the app is running and ready.

**Response:**
```json
{
  "success": true,
  "status": "running",
  "window": "active",
  "timestamp": "2025-10-29T10:00:00Z"
}
```

#### `GET /recordings`
List all saved recordings.

**Response:**
```json
{
  "success": true,
  "recordings": [
    {
      "filename": "recording-2025-10-29T06-12-32-052Z.wav",
      "path": "/path/to/recordings/recording-2025-10-29T06-12-32-052Z.wav",
      "size": 1234567,
      "created": "2025-10-29T06:12:32Z"
    }
  ]
}
```

### Custom Port Configuration

Change the HTTP port by setting the `HTTP_PORT` environment variable in your `.env` file:

```env
HTTP_PORT=4000
```

### n8n Workflow Examples

**Example 1: Auto-record scheduled Teams meetings**
- Trigger: Schedule (every 2 minutes)
- Check Teams calendar for meetings starting now
- If found → Start recording
- Wait for meeting duration
- Stop recording

**Example 2: Webhook trigger**
- Trigger: Webhook (instant notification from Teams)
- Parse meeting data
- Start/stop recording based on meeting status

**Example 3: Advanced workflow**
- Start recording
- Wait for meeting to end
- Stop recording
- Get recording file path
- Transcribe recording
- Send transcript via email/Slack

### Security Notes

- The HTTP API only accepts requests from `localhost` by default
- The app must be running for n8n to control it
- Recordings are saved locally in the `recordings/` folder
- No sensitive data is exposed via the API

## Project Structure

```
meetscribe/
├── main.js                      # Electron main process (window, IPC, HTTP API)
├── preload.js                   # Secure bridge between main and renderer
├── index.html                   # UI and renderer logic
├── package.json                 # Dependencies and scripts
├── n8n-workflow-example.json    # Example n8n workflow for Teams integration
├── .env                         # Environment variables (API key, port)
├── .env.example                 # Example environment file
├── .gitignore                   # Git ignore rules
├── recordings/                  # Saved audio recordings (auto-created)
└── README.md                    # This file
```

## How It Works

1. **Main Process** (`main.js`): 
   - Creates the Electron window
   - Handles file dialog via `choose-file` IPC handler
   - Transcribes audio locally using Whisper model via `transcribe-audio` IPC handler

2. **Preload Script** (`preload.js`): 
   - Safely exposes IPC methods to the renderer
   - Maintains security by not exposing full Node.js/Electron API

3. **Renderer** (`index.html`): 
   - Provides user interface
   - Communicates with main process via `window.electronAPI`
   - Displays transcription results

4. **Local Whisper**:
   - Uses `whisper-node` package which wraps `whisper.cpp`
   - Downloads model once (~140MB for base.en)
   - Processes audio entirely on your device
   - No internet required after model download

## Security & Privacy

This application follows Electron security best practices and respects your privacy:

- ✅ `contextIsolation: true` - Isolates preload script context
- ✅ `nodeIntegration: false` - Prevents Node.js access in renderer
- ✅ Preload script for safe IPC communication
- ✅ Content Security Policy in HTML
- ✅ **All processing happens locally** - no data sent to cloud servers
- ✅ **No API keys required** - completely private

## Supported Audio Formats

- MP3 (`.mp3`)
- WAV (`.wav`)
- M4A (`.m4a`)
- MP4 (`.mp4`)
- MPEG (`.mpeg`, `.mpga`)
- WebM (`.webm`)

**File Size Limit:** 25MB per file

**Model Options:**
- `tiny.en` - Fastest, less accurate (~75MB)
- `base.en` - Default, good balance (~140MB)
- `small.en` - More accurate, slower (~460MB)
- `medium.en` - Very accurate (~1.5GB)
- `large` - Best accuracy, slowest (~3GB)

To change the model, edit `main.js` and change `modelName: 'base.en'` to your preferred model.

## Troubleshooting

**Error: "Model download failed"**
- Make sure you have internet connection for first-time model download
- Model is downloaded once and cached locally
- Check available disk space (~140MB for base.en model)

**Error: "Whisper executable not found"**
- Try reinstalling dependencies: `npm install`
- Make sure Node.js version is 14 or higher

**Slow transcription:**
- First transcription may be slower (model download)
- Subsequent transcriptions run locally and are fast
- Consider using a smaller model (tiny.en) for faster processing
- Larger models (medium, large) provide better accuracy but are slower

## Development

**Run in development mode with DevTools:**
```bash
npm run dev
```

## Technologies Used

- [Electron.js](https://www.electronjs.org/) - Desktop application framework
- [whisper-node](https://www.npmjs.com/package/whisper-node) - Node.js bindings for Whisper
- [whisper.cpp](https://github.com/ggerganov/whisper.cpp) - C++ implementation of OpenAI Whisper
- [Node.js](https://nodejs.org/) - JavaScript runtime
- [dotenv](https://www.npmjs.com/package/dotenv) - Environment variable management (optional)

## License

MIT

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## Support

If you encounter any issues or have questions, please open an issue on the repository.

---

Built with ❤️ using Electron and OpenAI Whisper

