'use strict';
require('./bootstrap');const {connect,initialize,disconnect}=require('./db');(async()=>{const db=await connect();await initialize(db);console.log('Invitation-only collections and template catalog initialized in existing database.');await disconnect()})().catch(e=>{console.error(e.message);process.exitCode=1});
