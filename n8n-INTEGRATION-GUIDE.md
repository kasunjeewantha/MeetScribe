# n8n Integration Guide

## 🚀 Quick Test

The HTTP API is now running! Here's how to test it:

### 1. Check Status
```bash
curl http://localhost:3000/status
```

Expected response:
```json
{
  "success": true,
  "status": "running",
  "window": "active",
  "timestamp": "2025-10-29T06:34:15.717Z"
}
```

### 2. Start Recording via API
```bash
curl -X POST http://localhost:3000/start-recording \
  -H "Content-Type: application/json" \
  -d '{
    "meetingTitle": "Test Meeting",
    "meetingId": "test123"
  }'
```

**This will automatically click the "Record Audio" button in the app!**

### 3. Stop Recording via API
```bash
curl -X POST http://localhost:3000/stop-recording
```

**This will automatically click the "Stop Recording" button!**

### 4. List Recordings
```bash
curl http://localhost:3000/recordings
```

---

## 🔧 n8n Setup

### Step 1: Install n8n

```bash
npm install n8n -g
```

### Step 2: Start n8n

```bash
n8n start
```

n8n will open at http://localhost:5678

### Step 3: Import Workflow

1. In n8n, click **"Import from File"**
2. Select `n8n-workflow-example.json` from this project
3. You'll see a workflow with these nodes:
   - Schedule Trigger (runs every 2 minutes)
   - Get Teams Meetings (requires Microsoft Graph API)
   - Check if meeting active
   - Start Recording (HTTP POST)
   - Wait for meeting duration
   - Stop Recording (HTTP POST)

### Step 4: Configure Microsoft Graph API

To auto-detect Teams meetings, you need to:

1. **Create an Azure AD App**:
   - Go to https://portal.azure.com
   - Navigate to "Azure Active Directory" → "App registrations"
   - Click "New registration"
   - Name: "n8n-teams-integration"
   - Redirect URI: `http://localhost:5678/rest/oauth2-credential/callback`

2. **Set API Permissions**:
   - Add "Calendars.Read" permission
   - Add "OnlineMeetings.Read" permission

3. **Create Client Secret**:
   - In your app, go to "Certificates & secrets"
   - Create a new client secret
   - Copy the secret value

4. **Configure n8n Credentials**:
   - In n8n, go to "Credentials"
   - Add "Microsoft Graph API OAuth2"
   - Enter Client ID and Client Secret
   - Authorize the connection

### Step 5: Activate Workflow

1. Make sure your Whisper Transcriber app is running (`npm start`)
2. In n8n, click "Active" to enable the workflow
3. The workflow will now check your calendar every 2 minutes
4. When a Teams meeting starts, it will automatically start recording!

---

## 📋 Alternative: Simple Scheduler (No Teams Integration)

If you just want to test without Teams, create a simpler workflow:

### Manual Trigger Workflow

```json
{
  "nodes": [
    {
      "name": "Manual Trigger",
      "type": "n8n-nodes-base.manualTrigger"
    },
    {
      "name": "Start Recording",
      "type": "n8n-nodes-base.httpRequest",
      "parameters": {
        "url": "http://localhost:3000/start-recording",
        "method": "POST"
      }
    },
    {
      "name": "Wait 30 Seconds",
      "type": "n8n-nodes-base.wait",
      "parameters": {
        "amount": 30,
        "unit": "seconds"
      }
    },
    {
      "name": "Stop Recording",
      "type": "n8n-nodes-base.httpRequest",
      "parameters": {
        "url": "http://localhost:3000/stop-recording",
        "method": "POST"
      }
    }
  ]
}
```

This workflow:
1. Starts recording when you click "Execute Workflow"
2. Waits 30 seconds
3. Stops recording automatically

---

## 🔍 Troubleshooting

### API not responding
- Make sure the app is running: `npm start`
- Check the console output for "HTTP API server listening on port 3000"
- Try: `curl http://localhost:3000/status`

### Recording not starting
- Make sure the app window is open (not minimized)
- Check the app console for error messages
- Try clicking the record button manually first to test microphone permissions

### n8n can't connect
- Verify the app is running on localhost:3000
- Check firewall settings
- Try the curl commands first to isolate the issue

### Teams integration not working
- Verify Microsoft Graph API credentials are correct
- Check that you have "Calendars.Read" permissions
- Make sure your Teams meetings are in your default calendar

---

## 🎯 Advanced Use Cases

### 1. Send Transcription via Email
Add these nodes after recording stops:
- Get recordings list
- Get latest recording
- Transcribe (already built-in!)
- Send email with transcript

### 2. Slack Notification
When recording starts/stops, send a Slack message:
- Add "Slack" node after Start/Stop Recording
- Send message: "Recording started for [Meeting Title]"

### 3. Auto-Transcribe After Recording
- After Stop Recording node
- Add HTTP Request to trigger transcription
- Wait for transcription to complete
- Save transcript to file/database

### 4. Database Storage
- Save meeting metadata to database
- Link recording file path
- Store transcript when complete
- Create searchable meeting archive

---

## 📝 API Reference

### POST /start-recording
Starts recording from microphone.

**Optional Body:**
```json
{
  "meetingTitle": "Team Standup",
  "meetingId": "abc123",
  "startTime": "2025-10-29T10:00:00Z"
}
```

### POST /stop-recording
Stops current recording.

### GET /status
Returns app status.

### GET /recordings
Lists all saved recordings with metadata.

---

## 🔐 Security Considerations

1. **Local Only**: The API only listens on localhost by default
2. **No Authentication**: Assumes trusted local environment
3. **File Access**: Only exposes recordings directory
4. **No CORS**: Only accepts requests from localhost

For production use, consider adding:
- API key authentication
- HTTPS
- Rate limiting
- Request validation

---

## 📚 Resources

- [n8n Documentation](https://docs.n8n.io/)
- [Microsoft Graph API](https://docs.microsoft.com/en-us/graph/)
- [Teams Calendar API](https://docs.microsoft.com/en-us/graph/api/resources/calendar)
- [Whisper Model Documentation](https://github.com/openai/whisper)

---

**Need Help?** Check the main README.md or open an issue on GitHub.


