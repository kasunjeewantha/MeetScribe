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
