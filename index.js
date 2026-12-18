const express = require('express');
const path = require('path');
 
const app = express();
 
const appDirectory = path.join(__dirname, 'app');
 
app.use('/app', express.static(appDirectory));
 
app.get('/plugin-manifest.json', (req, res) => {
    res.sendFile(path.join(__dirname, 'plugin-manifest.json'));
});
 
app.get('/', (req, res) => {
    res.redirect('/app/widget.html');
});
 
app.get('/app', (req, res) => {
    res.redirect('/app/widget.html');
});
 
module.exports = app;
