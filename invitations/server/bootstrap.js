'use strict';
// The VPS's existing SNERA systemd credential is the sole source of database
// and merchant connection details; a dedicated override file controls Invites.
const fs=require('node:fs');const path=require('node:path');const dotenv=require('dotenv');
if(process.env.CREDENTIALS_DIRECTORY){const file=path.join(process.env.CREDENTIALS_DIRECTORY,'production.env');if(fs.existsSync(file)){for(const [k,v] of Object.entries(dotenv.parse(fs.readFileSync(file))))if(process.env[k]===undefined)process.env[k]=v}}
dotenv.config();
