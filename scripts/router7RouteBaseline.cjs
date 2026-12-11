#!/usr/bin/env node
'use strict';
// Auditoría estática de enrutamiento: no requiere dependencias ni conexión a servidores.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const baseline = JSON.parse(read('tests/ux/phase4RouteBaseline.json'));
const app = read('src/App.jsx');
const sidebar = read('src/components/navbar.jsx');
const actual = [...app.matchAll(/<Route\b[^>]*\bpath\s*=\s*["']([^"']+)["']/g)].map((m) => m[1]);
assert.deepEqual([...new Set(actual)].sort(), [...baseline.appRoutePaths].sort(), 'El árbol de rutas ha cambiado');
assert.equal(actual.length, baseline.appRoutePaths.length, 'Rutas duplicadas o inesperadas');
assert.match(app, /HashRouter as Router/, 'HashRouter no debe sustituirse por BrowserRouter');
assert.match(app, /path="\/\*"/, 'Debe preservarse la ruta externa protegida');
assert.match(app, /<ProtectedRoute>/, 'Se ha perdido el guard de sesión');
assert.match(app, /<Route path="\/informes-comerciales" element=\{<ProtectedRoute allowedRoles=\{\['admin', 'comercial'\]\}>/, 'Los informes comerciales deben admitir solo admin y comercial');
assert.match(app, /<Route path="\/centro-informes" element=\{<ProtectedRoute allowedRoles=\{\['admin'\]\}>/, 'Los informes generales deben seguir restringidos');
assert.match(app, /<Route path="\/sga" element=\{<ProtectedRoute>/, 'SGA sin control de ruta');
assert.match(sidebar, /userCanAccessRoute/, 'La navegación debe mantener filtrado por permisos');
console.log(`PASS: ${actual.length} rutas y sus guardas principales conservadas. HashRouter intacto.`);
