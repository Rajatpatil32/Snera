'use strict';
require('./bootstrap');
const config=require('./config');const {connect,initialize,disconnect}=require('./db');const {createApp}=require('./app');
(async()=>{const db=await connect();await initialize(db);const server=createApp(db,config).listen(config.port,'127.0.0.1',()=>console.log('SNERA invitation API listening on loopback port '+config.port));const stop=()=>server.close(()=>disconnect().finally(()=>process.exit(0)));process.on('SIGTERM',stop);process.on('SIGINT',stop)})().catch(e=>{console.error('Invitation service startup failed:',e.message);process.exit(1)});
