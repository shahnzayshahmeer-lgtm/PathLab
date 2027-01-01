const { send, enginePath } = require('../lib/engine');
module.exports = (req,res) => {
  if (req.method !== 'GET') { res.setHeader('Allow','GET'); return send(res,405,{error:'Use GET.'}); }
  try { enginePath(); return send(res,200,{status:'ready',engine:'C++17'}); }
  catch(e) { console.error(e); return send(res,503,{error:'C++ engine unavailable.'}); }
};
