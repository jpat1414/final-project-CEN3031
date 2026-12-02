import React, {useState} from 'react';
import {inviteFriend, plannerRequest, searchFriends} from './api.js';
const initial={name:'',goal:'',description:'',location:'',latitude:'',longitude:'',scheduled_at:''};
const displayTime = value => value ? new Date(value).toLocaleString() : 'Not scheduled';
export default function Planner({token}) {
 const [form,setForm]=useState(initial), [suggestions,setSuggestions]=useState(null), [selected,setSelected]=useState(''), [activities,setActivities]=useState([]), [invitations,setInvitations]=useState([]), [activityId,setActivityId]=useState(''), [email,setEmail]=useState(''), [busy,setBusy]=useState(false), [error,setError]=useState(''), [notice,setNotice]=useState('');
 const api=(path,method,body)=>plannerRequest(token,path,method,body);
 const change=(key,value)=>{setForm(f=>({...f,[key]:value}));if(['latitude','longitude'].includes(key)){setSuggestions(null);setSelected('');} if(key==='scheduled_at')setSelected('');};
 const run=async fn=>{setBusy(true);setError('');setNotice('');try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);}};
 function coordinates(){const latitude=Number(form.latitude),longitude=Number(form.longitude);if(!form.latitude.trim()||!form.longitude.trim()||!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)throw Error('Enter valid latitude and longitude.');return {latitude,longitude};}
 const refresh = async () => {
    const [a, i] = await Promise.allSettled([
        api('/activities'),
        api('/activities/invitations')
    ]);

    const errors = [];

    if (a.status === 'fulfilled') {
        setActivities(a.value.activities || []);
    } else {
        errors.push('Activities: ' + a.reason.message);
    }

    if (i.status === 'fulfilled') {
        setInvitations(i.value.invitations || []);
    } else {
        errors.push('Invitations: ' + i.reason.message);
    }

    if (errors.length > 0) {
        setError(errors.join(' | '));
    } else {
        setNotice('Activities and invitations refreshed.');
    }
};
 const find=()=>run(async()=>{const {latitude,longitude}=coordinates();setSuggestions(null);setSelected('');const data=await api(`/weather/suggestions?lat=${latitude}&lon=${longitude}`);setSuggestions(data.suggestions);});
 const create=e=>{e.preventDefault();run(async()=>{const data=await api('/activities','POST',{...form,...coordinates(),scheduled_at:selected||(form.scheduled_at?new Date(form.scheduled_at).toISOString():null)});setActivities(old=>[data.activity,...old.filter(a=>a.id!==data.activity.id)]);setActivityId(String(data.activity.id));setForm(initial);setSelected('');setSuggestions(null);setNotice('Activity created. You can now invite friends.');});};
 const invite=e=>{e.preventDefault();run(async()=>{const result=await searchFriends(token,email.trim());const friend=result.users.find(user=>user.email.toLowerCase()===email.trim().toLowerCase());if(!friend||friend.friendship_status!=='accepted')throw Error('Invite an accepted friend using their registered email.');await inviteFriend(token,Number(activityId),Number(friend.id));setEmail('');setNotice('Invitation sent.');const data=await api('/activities/invitations');setInvitations(data.invitations);});};
 return <div className="planner"><fieldset disabled={busy}><legend>Plan your next outdoor activity</legend><div className="planner-grid"><section className="planner-panel"><h2>Create activity</h2><form onSubmit={create}>{[['name','Activity name'],['goal','Goal'],['description','Description (optional)'],['location','Location'],['latitude','Latitude'],['longitude','Longitude']].map(([key,label])=><label key={key}>{label}<input required={key!=='description'} value={form[key]} onChange={e=>change(key,e.target.value)} type={['latitude','longitude'].includes(key)?'number':'text'} step={['latitude','longitude'].includes(key)?'any':undefined}/></label>)}<label>Scheduled time (optional)<input type="datetime-local" value={form.scheduled_at} onChange={e=>change('scheduled_at',e.target.value)}/></label>{selected&&<p>Selected forecast: {displayTime(selected)}</p>}<button type="submit">Create activity</button></form></section><section className="planner-panel"><h2>Time suggestions</h2><p className="muted">Enter the activity coordinates to find the best upcoming NWS forecast periods. Scores are general outdoor suitability, not a safety guarantee.</p><button type="button" onClick={find}>Find recommended times</button>{suggestions?.length===0&&<p>No suitable forecast periods found.</p>}{suggestions?.map((s,i)=><article className="suggestion" key={s.startTime}><small>{i===0?'BEST AVAILABLE':'ALTERNATIVE'}</small><h3>{displayTime(s.startTime)}</h3><strong>{s.weatherScore}/100</strong><p>{s.shortForecast} · {s.temperature==null?'Unknown temperature':`${s.temperature}°${s.temperatureUnit}`} · Rain: {s.probabilityOfPrecipitation==null?'Unknown':`${s.probabilityOfPrecipitation}%`} · Wind: {s.windSpeed||'Unknown'}</p><p>{s.reason}</p><button type="button" aria-pressed={selected===s.startTime} onClick={()=>{setSelected(s.startTime);setForm(f=>({...f,scheduled_at:''}));}}>{selected===s.startTime?'Selected':'Use this time'}</button></article>)}</section><section className="planner-panel"><h2>Invite friends</h2><form onSubmit={invite}><label>Activity<select required value={activityId} onChange={e=>setActivityId(e.target.value)}><option value="">Select activity</option>{activities.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>Friend's registered email<input id="friend-email" type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><button>Send invitation</button></form></section><section className="planner-panel"><h2>My activities & invitations</h2><button type="button" onClick={()=>run(refresh)}>Load / refresh activities and invitations</button>{activities.map(a=><article className="suggestion" key={a.id}><strong>{a.name}</strong><p>{a.location} · {displayTime(a.scheduled_at)}</p><button type="button" onClick={() => {
    setActivityId(String(a.id));
    document.getElementById('friend-email')?.focus();
}}>Invite a friend</button></article>)}{invitations.map(i=><article className="suggestion" key={i.id}><strong>{i.activity.name} — {i.status}</strong><p>From: {i.organizer.name} · {i.activity.location} · {displayTime(i.activity.scheduled_at)}</p>{i.status==='pending'&&['accepted','declined'].map(status=><button key={status} type="button" onClick={()=>run(async()=>{await api(`/activities/invitations/${i.id}`,'PATCH',{status});setInvitations(old=>old.map(x=>x.id===i.id?{...x,status}:x));})}>{status==='accepted'?'Accept':'Decline'}</button>)}</article>)}</section></div></fieldset>{busy&&<p>Working…</p>}{error&&<p role="alert" className="error">{error}</p>}{notice&&<p className="planner-notice" aria-live="polite">{notice}</p>}</div>;
}
