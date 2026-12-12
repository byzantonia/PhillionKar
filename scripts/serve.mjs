import {createGameServer} from './server.mjs';
createGameServer().listen(4173,'127.0.0.1',()=>console.log('PhillionKar is ready at http://localhost:4173 (admin: /admin.html)'));
