const express = require('express');
const { db } = require('../config');
const { authMiddleware } = require('../middleware');
const router = express.Router();
router.use(authMiddleware.authenticateToken);
router.post('/', async (req,res) => {
  const { activityId, email } = req.body || {};
  if (!Number.isSafeInteger(activityId) || activityId < 1 || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return res.status(400).json({message:'Valid activity and email required'});
  try {
    const [result] = await db.execute(`INSERT INTO activity_invitations (activity_id, invitee_id)
      SELECT a.id, u.id FROM activities a JOIN users u ON u.email = ?
      WHERE a.id = ? AND a.organizer_id = ? AND u.id <> a.organizer_id`, [email.trim(),activityId,req.user.userId]);
    if (!result.affectedRows) return res.status(404).json({message:'Activity or eligible registered friend not found'});
    res.status(201).json({message:'Invitation sent'});
  } catch(e) { if(e.code === 'ER_DUP_ENTRY') return res.status(409).json({message:'Friend already invited'}); console.error(e); res.status(500).json({message:'Unable to send invitation'}); }
});
router.get('/', async (req,res) => {
  try {
    const [rows] = await db.execute(`SELECT i.id, i.status, a.name, a.location, DATE_FORMAT(a.scheduled_at, '%Y-%m-%dT%H:%i:%sZ') AS scheduled_at, a.organizer_id, o.name AS organizer_name, u.email AS invitee_email FROM activity_invitations i JOIN activities a ON a.id=i.activity_id JOIN users o ON o.id=a.organizer_id JOIN users u ON u.id=i.invitee_id WHERE i.invitee_id=? OR a.organizer_id=? ORDER BY i.id DESC`, [req.user.userId,req.user.userId]);
    res.json({invitations:rows.map(r=>({...r, outgoing:String(r.organizer_id)===String(req.user.userId)}))});
  } catch(e) { console.error(e); res.status(500).json({message:'Unable to load invitations'}); }
});
router.patch('/:id', async (req,res) => {
  const id=Number(req.params.id), status=req.body?.status;
  if (!Number.isSafeInteger(id)||id<1||!['accepted','declined'].includes(status)) return res.status(400).json({message:'Invalid invitation response'});
  try { const [r]=await db.execute('UPDATE activity_invitations SET status=? WHERE id=? AND invitee_id=? AND status=\'pending\'',[status,id,req.user.userId]); if(!r.affectedRows) return res.status(404).json({message:'Pending invitation not found'}); res.json({message:'Invitation updated'}); } catch(e){console.error(e);res.status(500).json({message:'Unable to update invitation'});}
});
module.exports=router;
