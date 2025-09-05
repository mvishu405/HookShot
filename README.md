# Simple GitHub Webhook Deployer

Minimal webhook deployer that verifies GitHub signatures and runs deployment scripts.

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment:**
   ```bash
   # Edit .env file
   WEBHOOK_SECRET=your_github_webhook_secret
   PORT=3000
   ```

3. **Configure projects:**
   ```json
   // Edit projects.json
   {
     "projects": {
       "my-app": {
         "repository": "username/my-app",
         "directory": "/path/to/my-app"
       }
     }
   }
   ```

4. **Create deploy script:**
   ```bash
   # Copy template to your project directory
   cp deploy.sh.template /path/to/my-app/deploy.sh
   chmod +x /path/to/my-app/deploy.sh
   ```

5. **Start server:**
   ```bash
   npm start
   ```

## How it works

1. GitHub sends webhook to `/webhook`
2. Server verifies signature
3. Finds project by repository name
4. Runs `./deploy.sh` in project directory

## Files

- `app.js` - Main webhook server (75 lines)
- `projects.json` - Project configuration
- `.env` - Environment variables
- `deploy.sh.template` - Deployment script template
