// What is said on Patrol: by an officer in one of five tones (people.js toneOf), and by a driver as they take it. {n}: the driver's last name; {w}: what they
// were stopped for; {v}, {l}: how fast, and the limit; {s}: the street.
const O = {
  hello: {
    plain: ['Good evening. License and registration, please.', 'Evening. Do you know why I stopped you?', 'Hello there. License and registration.'],
    warm: ['Hey there, how is your evening going? License and registration when you get a second.', 'Good evening! Nothing to worry about. Can I see your license?', 'Hi, sorry to hold you up. License and registration, please.'],
    hard: ['License. Registration. Now, please.', 'Engine off. License and registration.', 'You in some kind of hurry? License.'],
    edge: ['Hands where I can see them, please. Slowly. License and registration.', 'Keep your hands on the wheel for me. Okay. License?', 'Do not reach for anything yet. Tell me where your license is.'],
    tired: ['Evening. License and registration.', 'License, please. It has been a long one.', 'Alright. License and registration, let us get this done.'],
  },
  why: {
    speeding: ['I had you at {v} in a {l}.', 'You were doing {v} back there. It is a {l}.', '{v} miles an hour on {s}. The limit is {l}.'],
    'a tail light out': ['Your left tail light is out.', 'Did you know you have a tail light out?'],
    'on the phone': ['You were on your phone back there.', 'I saw the phone in your hand at the light.'],
    'expired plates': ['Your registration is expired.', 'Your tags ran out a while ago.'],
    'ran a red light': ['You went straight through that red.', 'That light was red, and you did not slow down.'],
    weaving: ['You were all over the lane back there.', 'You have been drifting across the line for three blocks.'],
    call: ['We had a call about a car like this one.', 'Your car matches one we are looking for.'],
    '': ['Just a routine check.', 'I will not keep you long. Just checking a few things.'],
  },
  sit: { plain: ['Sit tight, I will be right back.'], warm: ['Hang tight for me, this will not take long.'], hard: ['Stay in the car.'], edge: ['Stay in the car. Hands on the wheel. Do not move.'], tired: ['Wait here.'] },
  warn: {
    plain: ['I am going to let you off with a warning. Drive safe.', 'Just a warning tonight. Take care of it.'],
    warm: ['You seem like good people. Just a warning, alright? Get home safe.', 'No ticket tonight. Slow it down for me, and have a good one.'],
    hard: ['Warning this time. There will not be a second one.'], edge: ['Okay. Okay. You can go. Just a warning.'], tired: ['You know what, just go. Consider it a warning.'],
  },
  ticket: {
    plain: ['I am writing you a citation. You can pay it or contest it, the date is on the back.', 'Here is your ticket. Sign at the bottom, please.'],
    warm: ['I do have to write this one up, sorry. The details are on the back.', 'I have to give you a ticket for that. Drive safe, okay?'],
    hard: ['That is a ticket. Sign it.', 'Here. Maybe next time you will watch the road.'], edge: ['Take the ticket, please. Then you can go.'], tired: ['Ticket. Sign there. Drive safe.'],
  },
  out: {
    plain: ['Step out of the vehicle for me, please.', 'I need you to step out of the car.'], warm: ['Can you hop out of the car for me? Nice and easy.'],
    hard: ['Out of the car. Now.'], edge: ['Out of the car! Slowly! Let me see your hands!'], tired: ['Step out of the car, please.'],
  },
  drinking: ['How much have you had to drink tonight?', 'I can smell alcohol. How many have you had?'],
  test: ['Walk nine steps along the line for me. Heel to toe.', 'Follow my finger with your eyes. Do not move your head.'],
  sober: ['Alright, you are good. Thank you for doing that.'],
  arrest: {
    plain: ['Turn around, hands behind your back. You are under arrest.'], warm: ['I am sorry, but I have to take you in. Hands behind your back.'],
    hard: ['Hands behind your back. You are done for tonight.'], edge: ['Turn around! Hands behind your back! Do it now!'], tired: ['Turn around. You are under arrest.'],
  },
  rights: ['You have the right to remain silent. Do you understand that?'],
  freeze: ['Show me your hands! Show me your hands!', 'Let me see your hands! Right now!', 'Stop reaching! Stop reaching!'],
  easy: ['Okay. It is just the wallet. Okay. Sorry. Keep them where I can see them.', 'Alright. Alright. Just your papers. Slowly.'],
  gun: ['Gun! Gun! Drop it!', 'Drop the weapon! Drop it!', 'Police! Drop the gun!', 'Drop it! Drop it now!'],
  shots: ['Shots fired! Shots fired! Unit {u}, {s}! 10-33!', '10-33, 10-33! Shots fired, {s}!', 'Unit {u}, shots fired! {s}! Taking fire!'],
  outside: ['Unit {u}, 10-97 at the bank. Setting up on the front, nobody goes in.', 'Unit {u}, I have eyes on the door. One in the car, engine running.'],
  many: ['10-33! Shots fired, {n} suspects, {s}! Send everybody!', 'Shots fired, {n} of them, all armed, {s}! 10-33!'],
  street: ['Hey! What is going on here?', 'You. Yeah, you. Come here a second.', 'Everything alright over here?'],
  settle: ['Take it somewhere else, alright?', 'Go home. Last time I tell you.', 'I do not want to see you out here again tonight.'],
  punched: ['Hey! Hey! Break it up! Hands behind your back!', 'Did you just hit somebody? Turn around. Now.'],
  halt: ['Stop! Police!', 'Hey! Stop right there!'],
  need: ['Unit {u}, 10-78! I need backup, {s}, Code 3!', '10-78, 10-78! I am alone out here, {s}!', 'Where is my backup? 10-78, {s}!'],
  imhit: ['I am hit! I am still up!', 'I am hit! It is the vest, it is the vest!', 'Ah! I took one!'],
  kneel: ['On your knees! Hands on your head! Do it!', 'Get down! On your knees! Do not move!', 'Down! Down! Hands on your head!'],
  code4: ['Code 4, {s}. One 10-15.', 'Suspect is 10-15. We are Code 4 at {s}.', 'Shots fired call is Code 4. One in custody.'],
  medic: ['Suspect is wounded. 10-52, {s}.', 'I need a 10-52 for the suspect, {s}.'],
  breathing: ['He is breathing. GSW, tell them to hurry.', 'Still with us. GSW. Where is that 10-52?', 'I have got a pulse. Applying pressure.'],
  here: ['Unit {u}, 10-97.', '10-97, Unit {u}, on scene.'],
  coming: ['Unit {u}, 10-76, Code 3!', 'Unit {u}, 10-4, 10-76!', '10-76, Unit {u}, hang on!'],
  down: ['Suspect down! 10-52, Code 3, {s}!', 'One down, {s}. Roll me a 10-52, Code 3!', 'Suspect is down! GSW! I need a 10-52 at {s}!'],
  hit: ['11-99! 11-99! Officer down, {s}!', 'I am hit! 11-99, {s}!'],
  runs: ['10-80, they are not stopping, {s}!', 'Vehicle is fleeing, {s}, in pursuit!', 'They took off! Pursuing on {s}!'],
  foot: ['10-80 on foot, {s}!', 'They are running! On foot, {s}!', 'Stop! Police! Stop running!'],
  caught: ['One 10-15. We are Code 4.', 'Suspect in custody, 10-15.'],
  lost: ['We lost them. Last seen on {s}.', 'They are gone. Calling it off.'],
  felony: ['Driver! Turn off the engine and throw the keys out!', 'Driver! Hands out of the window, both of them!'],
  search: ['I am going to take a look in the car. Stand over there for me.', 'Anything in the car I should know about?'],
  clean: ['Nothing in the car. Alright, thank you for your patience.'],
  drugs: ['Well, well. What have we got here?', 'You want to tell me what this is?', 'That is not flour.', 'I found something. Turn around for me.'],
  found: ['Well, look at that. There is a gun under this seat.', 'We have got a weapon in here.'],
  copy: ['10-4, on my way.', '10-4, show me 10-76.', 'Copy that, dispatch.', 'Show me en route.'],
  clear: ['Code 4 on {s}. Show me 10-8.', 'All clear here. 10-8.'],
  stopping: ['Dispatch, traffic stop, {s}. {c}, plate {p}.', 'Pulling one over on {s}. {c}, {p}.'],
  hits: ['Dispatch, that plate comes back stolen. Send me another unit.', 'That is a hit. The car is stolen.'],
  wanted: ['Driver has a warrant out for {x}.', 'Dispatch, confirm a warrant, {x}?'],
  calm: ['Alright, everybody take a breath. What happened here?', 'Okay, one at a time. Who wants to start?', 'Let us keep it down. You two know each other?'],
  apart: ['You go that way, you go this way. We are done here tonight.', 'Shake hands or walk away. Either one works for me.'],
  crash: ['Is anybody hurt? Okay. Let us get you both off the road.', 'Everybody okay? I will need both of your licenses.'],
  relief: ['I need a minute, dispatch.', 'Dispatch... I need to come in for a while.'],
};
const D = {
  hello: {
    polite: ['Good evening, officer. Here you go.', 'Evening. License is in my back pocket, I am going to reach for it now.', 'Yes, of course. One moment.', 'Of course. It is in the glove box, is it okay if I reach for it?', 'Sure thing. Sorry about this.'],
    nervous: ['Uh, yes. Yes. Hold on. It is here somewhere.', 'Okay. Okay. Sorry. I have never done this before.', 'Did I do something? I did not do anything, did I?', 'Sorry, my hands are shaking. Here.'],
    chatty: ['Evening! Busy night? My cousin is a cop, over in Bellmont. Here you go.', 'Oh man, my wife is going to kill me. Here is my license.', 'You know, in twenty years I have never been pulled over. Is it always this bright?', 'Is that the new flashlight? That is a good flashlight. Here you go.'],
    rude: ['Seriously? You have nothing better to do?', 'Do you have any idea how late I am?', 'There are actual criminals out there, you know that?', 'This is ridiculous. Here. Take it.', 'What now.'],
    quiet: ['Here.', '...'], drunk: ['Heyyy, officer. Is there a, uh, a problem?', 'I am fine. I am totally fine. Here is my... that is my gym card.'],
  },
  why: {
    polite: ['Oh. You are right, I am sorry about that.', 'I had no idea. I will take care of it.', 'That is on me. I was not paying attention.', 'I thought so when I saw the lights. Sorry.'], nervous: ['Oh no. Oh no, I did not even notice. I am so sorry.', 'I am late to pick up my kid, I was not thinking.'],
    chatty: ['Was I? This car has a mind of its own, I swear.', 'You got me. I was singing along to the radio.', 'Ha. My mother always said this would happen.', 'See, the thing about that is... no, you know what, there is no thing.'], rude: ['No, I was not.', 'Everybody does it. Go stop somebody else.', 'Are you filming this? Good.'],
    quiet: ['Okay.', 'Alright.'], drunk: ['Nooo. No, that was the other guy.', 'The road moved.'],
  },
  thanks: { polite: ['Thank you, officer. Have a good night.', 'I appreciate it. Really.', 'Understood. Good night.'], nervous: ['Thank you. Thank you so much.', 'So I can go? I can just go? Okay. Okay.'], chatty: ['You are a saint. Stay safe out there!', 'I am telling everybody about you. In a good way!', 'Hey, thank you. And get some sleep, you look beat.'], rude: ['Great. Wasted my whole night.'], quiet: ['Thanks.'], drunk: ['Best cop ever.'] },
  ticket: { polite: ['Fair enough. Thank you.'], nervous: ['How much is it? Oh no.'], chatty: ['Well, that is dinner gone.'], rude: ['Unbelievable. See you in court.', 'Hope you hit your quota.'], quiet: ['Fine.'], drunk: ['What is this?'] },
  out: { polite: ['Okay. Okay, I am getting out.'], nervous: ['Am I in trouble? Please, I did not do anything.'], chatty: ['Whoa, okay, okay.'], rude: ['You have got to be kidding me.', 'Do not touch me.'], quiet: ['...'], drunk: ['Sure. Sure. Whoops.'] },
  held: { polite: ['This is a mistake.'], nervous: ['Please, no, please.'], chatty: ['Can we talk about this?'], rude: ['I want your badge number!', 'My lawyer is going to love this.'], quiet: ['I want a lawyer.'], drunk: ['You are not my friend anymore.'] },
  drinks: ['Two beers. Maybe three.', 'Just one. One big one.', 'Nothing! Well. Dinner.'],
  mouth: ['What are you looking at, officer?', 'Nice hat! Your mother pick it out?', 'Go catch a real criminal!', 'You going to do something, or just stand there?', 'Hey! Hey, pig! Over here!'],
  answer: ['I am just standing here.', 'It is a free country.', 'Nothing. Nothing is going on.', 'I was singing. Is that a crime?'],
  robbed: ['Take it! Take it, just do not hurt me!', 'Okay! Okay! Here!', 'Somebody call the police!'],
  mug: ['Phone. Wallet. Now.', 'Give me everything. Hurry up!', 'Do not look at me! Empty your pockets!'],
  loot: ['Go! Go! Go!', 'Get in! Get in the car!', 'Drive! Drive!'],
  scared: ['Do not shoot! It is my wallet! It is just my wallet!', 'Okay! Okay! Hands are up!'],
  hurt: ['Aah! You shot me!', 'I am hit! I am hit!', 'My leg!', 'God! Stop! Stop!'],
  pull: ['I am not going back!', 'Get away from me!', 'You should have let me go!'],
  give: ['Okay! Okay! I give up! Do not shoot!', 'I am done! I am done!'],
  flee: ['Not tonight.', 'Sorry about this!'],
  fight: ['He started it!', 'She owes me forty dollars!', 'He took my parking spot, I have had that spot for nine years!', 'It was a joke! It was just a joke!'],
  crash: ['He came out of nowhere!', 'I looked down for one second.', 'My neck is fine. The car is not.'],
};
// Central, on the radio
const C = {
  shots: ['All units, 10-33. Shots fired, {s}. {b}, respond Code 3.', '10-33, all units hold the air. Shots fired at {s}. {b}, Code 3.', 'Copy shots fired, {s}. {b}, you are Code 3.'],
  down: ['11-99, 11-99, officer down, {s}. All units, Code 3. Rolling a 10-52.', 'All units, 11-99 at {s}. Medics are on the way.'],
  bank: ['All units, 211 in progress, Alder Savings Bank, {s}. Multiple suspects, masked, armed. Code 3.', 'Silent alarm, Alder Savings Bank, {s}. 211 in progress. All units, Code 3.'],
  mug: ['Any unit, 211 on the street, {s}. {n} in ski masks, leaving in {c}.', '211, {s}. Masked suspects, {c}, plate {p}.'],
  medic: ['10-4, 10-52 is 10-76 to {s}, Code 3.', 'Copy one down. Medics are rolling to {s}.'],
  clear: ['10-4, Code 4 at {s}. Air is open.', 'Copy, one 10-15. All units, Code 4.'],
  bolo: ['All units, BOLO for {n}, armed, last seen {s}.', 'BOLO, all units. {n}, on foot or in a vehicle, {s}. Armed.'],
  chase: ['10-80, {s}. All units stay clear of the route.', 'Copy, pursuit on {s}. Keep me posted on your speed.'],
};
const last = new Map();
// one of a list, or of the list for a tone, with what goes in it
export function said(rng, l, how = '', v = {}) {
  if (l && !Array.isArray(l)) l = l[how] ?? l[''] ?? l.plain;
  if (!l) return '';
  return l[Math.floor(rng() * l.length)].replace(/\{(\w)\}/g, (_, c) => v[c] ?? '');
}
export function line(rng, who, key, how, v = {}) {
  let l = (who === 'O' ? O : who === 'C' ? C : D)[key];
  if (l && !Array.isArray(l)) l = l[how] ?? l.plain ?? l.polite ?? l[''];
  if (!l) return '';
  // (not the one that was said the last time)
  const k = `${who}${key}${how}`;
  let i = Math.floor(rng() * l.length);
  if (l.length > 1 && last.get(k) === i) i = (i + 1) % l.length;
  last.set(k, i);
  return l[i].replace(/\{(\w)\}/g, (_, c) => v[c] ?? '');
}
