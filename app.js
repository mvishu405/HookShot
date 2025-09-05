require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const { exec } = require('child_process');
const fs = require('fs');

const app = express();
const projectsConfig = require('./projects.json');

const PORT = process.env.PORT || 3000;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;

if (!WEBHOOK_SECRET) {
    console.error('WEBHOOK_SECRET is required');
    process.exit(1);
}

app.use(express.json({ verify: (req, res, buf) => { req.rawBody = buf; } }));

// Simple JSON logging
function log(level, message, data = {}) {
    const logEntry = {
        timestamp: new Date().toISOString(),
        level,
        message,
        ...data
    };
    console.log(JSON.stringify(logEntry));

    // Save to file
    fs.appendFileSync('webhook.log', JSON.stringify(logEntry) + '\n');
}

// Verify GitHub signature
function verifySignature(req) {
    const signature = req.headers['x-hub-signature-256'];
    if (!signature) return false;

    const hmac = crypto.createHmac('sha256', WEBHOOK_SECRET);
    hmac.update(req.rawBody);
    const expected = `sha256=${hmac.digest('hex')}`;

    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

// Find project by repository
function findProject(repositoryName) {
    for (const [projectName, config] of Object.entries(projectsConfig.projects)) {
        if (config.repository === repositoryName) {
            return { name: projectName, config };
        }
    }
    return null;
}

// Deploy project - execute deploy.sh inside project directory
function deployProject(projectName, projectConfig, webhookData) {
    return new Promise((resolve, reject) => {
        log('info', 'Starting deployment', {
            project: projectName,
            repository: webhookData.repository?.full_name,
            directory: projectConfig.directory
        });

        const env = {
            ...process.env,
            PROJECT_NAME: projectName,
            REPOSITORY: webhookData.repository?.full_name,
            BRANCH: webhookData.ref?.replace('refs/heads/', ''),
            COMMIT_ID: webhookData.head_commit?.id
        };

        // Execute ./deploy.sh inside the project directory
        exec('./deploy.sh', { cwd: projectConfig.directory, env }, (error, stdout, stderr) => {
            log('info', 'Build log', {
                project: projectName,
                stdout: stdout.trim(),
                stderr: stderr.trim()
            });
            if (error) {
                log('error', 'Deployment failed', {
                    project: projectName,
                    error: error.message,
                    code: error.code,
                    directory: projectConfig.directory,
                    stdout: stdout.trim(),
                    stderr: stderr.trim()
                });
                reject(error);
            } else {
                log('info', 'Deployment completed', {
                    project: projectName,
                    stdout: stdout.trim(),
                    stderr: stderr.trim()
                });
                resolve({ stdout, stderr });
            }
        });
    });
}

// Webhook endpoint
app.post('/webhook', async (req, res) => {
    const webhookData = req.body;

    log('info', 'Webhook received', {
        repository: webhookData.repository?.full_name,
        event: req.headers['x-github-event'],
        sender: webhookData.sender?.login
    });

    if (!verifySignature(req)) {
        log('warn', 'Invalid signature', { repository: webhookData.repository?.full_name });
        return res.status(401).json({ error: 'Invalid signature' });
    }

    const project = findProject(webhookData.repository?.full_name);
    if (!project) {
        log('warn', 'Repository not configured', { repository: webhookData.repository?.full_name });
        return res.status(200).json({ message: 'Repository not configured' });
    }

    try {
        await deployProject(project.name, project.config, webhookData);
        res.json({ message: 'Deployment triggered', project: project.name });
    } catch (error) {
        log('error', 'Unexpected error', {
            project: project.name,
            error: error.message,
            stack: error.stack
        });
        res.status(500).json({ error: 'Deployment failed', message: error.message });
    }
});

app.get('/health', (req, res) => {
    res.json({ status: 'ok', projects: Object.keys(projectsConfig.projects) });
});

app.listen(PORT, () => {
    log('info', 'Webhook server started', { port: PORT, projects: Object.keys(projectsConfig.projects) });
});