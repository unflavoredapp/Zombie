// Why somebody is out tonight, on Patrol, and how it is told through a car window: what they say, what an officer makes of it in each tone (people.js
// toneOf), and what they say to that. A story is somebody's own from the moment they are on the road (people.js driver). kind: how much an
// officer who hears it lets them off (-1..1). Those with something to hide have stories too, and they do not hold.
// Nothing here says what anybody looks like, and no story goes with a look.
export const STORIES = [
  { id: 'nurse', kind: 0.7, a: ['Work. St. Brigid, I am on nights this week.', 'The hospital. I am a nurse, my shift started ten minutes ago.'],
    r: { warm: ['My sister did nights there for years. How are you holding up?'], plain: ['Night shift. Okay.'], hard: ['Then leave the house earlier.'], edge: ['Okay. Okay. Badge or anything with you?'], tired: ['Nights. Yeah. I know the feeling.'] },
    b: { warm: ['Coffee and spite, mostly.'], hard: ['Somebody called in sick. I got the call at dinner.'], '': ['We are two people short. As usual.'] } },
  { id: 'daughter', kind: 0.6, a: ['Picking up my daughter. Her recital ended half an hour ago and I missed it.', 'My kid is waiting outside the school. On her own.'],
    r: { warm: ['How old is she?'], plain: ['Which school?'], hard: ['And if you had hit somebody else\'s kid on the way?'], edge: ['Alright. Is anybody with her?'], tired: ['I have two of my own. I get it.'] },
    b: { warm: ['Eight. She plays the cello. Badly. I have never missed one before.'], hard: ['... You are right. You are right.'], '': ['She stopped answering my texts. That is how I know I am in trouble.'] } },
  { id: 'pizza', kind: 0.2, a: ['Delivering. I have got two large and a garlic bread getting cold back there.', 'Dover Street. Pizza. If it is late it comes out of my pay.'],
    r: { warm: ['I can smell it from here. You are killing me.'], plain: ['How many of these do you do a night?'], hard: ['No pizza is worth that.'], edge: ['What is in the box? Okay. Pizza. Okay.'], tired: ['What is on it?'] },
    b: { warm: ['I would offer you a slice, but I feel like that is a crime.'], hard: ['Tell that to my manager.'], '': ['Twenty. Thirty on game nights.'] } },
  { id: 'fight', kind: 0.3, a: ['Nowhere. Just driving. I had a fight with my wife.', 'I do not know. Away from the house for an hour.'],
    r: { warm: ['Those nights happen. You alright to drive?'], plain: ['Everybody okay at home?'], hard: ['So you took it out on the road.'], edge: ['Is anybody hurt? At home, is anybody hurt?'], tired: ['Yeah. The couch or the car. I have done both.'] },
    b: { warm: ['I think so. Thanks for asking. Nobody has asked me that today.'], hard: ['I guess I did.'], '': ['It was about a dishwasher. Eleven years, and it is always the dishwasher.'] } },
  { id: 'interview', kind: 0.4, a: ['Home. I just had a job interview. I think it went well?', 'Coming back from an interview over in Bellmont. Second round.'],
    r: { warm: ['Hey, good for you. What is the job?'], plain: ['At this hour?'], hard: ['Let us see if you still need it after this.'], edge: ['Bellmont. Long drive. Okay.'], tired: ['Somebody still wants to work. Good.'] },
    b: { warm: ['Zookeeper. Well. Assistant. Well. Penguins.'], hard: ['Please do not. I have been out of work since spring.'], '': ['They kept me two hours. That is good, right? That is a good sign?'] } },
  { id: 'dog', kind: 0.6, a: ['The animal hospital. My dog ate a sock.', 'My dog is in the back, he ate something, he is not right.'],
    r: { warm: ['Oh no. What is his name?'], plain: ['Is he breathing okay?'], hard: ['You will not help him from a ditch.'], edge: ['Is the dog friendly? Is he tied up back there?'], tired: ['It is always the sock.'] },
    b: { warm: ['Biscuit. It is not even the first sock.'], hard: ['I know. I know. I panicked.'], '': ['He is looking at you like it is your fault. Sorry about that.'] } },
  { id: 'band', kind: 0.1, a: ['Got a show at the Anchor in, like, five minutes. I am the drummer.', 'We are on at ten. It is ten.'],
    r: { warm: ['Any good?'], plain: ['What is the band called?'], hard: ['Then they can start without you.'], edge: ['What is all that in the back? Drums. Right.'], tired: ['Do me a favor and do not play near Birch Street.'] },
    b: { warm: ['Honestly? No. But we are loud.'], hard: ['They have. I can hear them from here. It is bad.'], '': ['Municipal Goose. Do not laugh.'] } },
  { id: 'first', kind: 0.5, a: ['Just... practicing. I got my license on Tuesday.', 'Driving around. I have only had it four days. My license, I mean.'],
    r: { warm: ['Congratulations. You are doing fine, breathe.'], plain: ['Four days. Alright, then this is a good time to learn something.'], hard: ['It shows.'], edge: ['Both hands on the wheel. No, that is good. That is right.'], tired: ['And you wanted to spend it with me.'] },
    b: { warm: ['Am I supposed to sign something? They did not cover this part.'], hard: ['My mom is going to take the car back.'], '': ['I stalled it twice when I saw the lights.'] } },
  { id: 'funeral', kind: 0.8, a: ['Home. We buried my father today.', 'My dad\'s place. To lock it up. The funeral was this morning.'],
    r: { warm: ['I am so sorry. Take your time, there is no rush here.'], plain: ['I am sorry for your loss.'], hard: ['... I am sorry to hear that.'], edge: ['I... okay. I am sorry. I am sorry.'], tired: ['I lost mine in March. I am sorry.'] },
    b: { warm: ['Thank you. He taught me to drive on this street. He would be furious with me.'], hard: ['Yeah.'], '': ['I do not even remember the last ten blocks.'] } },
  { id: 'fish', kind: 0, a: ['Fishing. They bite better at night.', 'The river. There is a catfish in there that owes me a lure.'],
    r: { warm: ['Under the Mill Lane bridge? Try the deep side.'], plain: ['License for that too, I hope.'], hard: ['I did not ask about the fish.'], edge: ['That is a rod? Okay. That is a rod.'], tired: ['Sounds quiet. Must be nice.'] },
    b: { warm: ['See, now I cannot tell if that is a tip or a trap.'], hard: ['You did ask where I was going.'], '': ['Nobody ever catches him. That is not the point.'] } },
  { id: 'date', kind: 0.2, a: ['A date. My first one since the divorce. Do I look nervous?', 'Meeting somebody on Main. I am already late. I changed shirts four times.'],
    r: { warm: ['The shirt is good. You are going to be fine.'], plain: ['Then I will try to be quick.'], hard: ['They will like you better alive.'], edge: ['Okay. Just, hands on the wheel while we talk.'], tired: ['Go get them. After this.'] },
    b: { warm: ['Really? Not too much? It has little anchors on it.'], hard: ['That is... actually fair.'], '': ['Could you maybe write that I was heroic?'] } },
  { id: 'none', kind: -0.3, a: ['Why does that matter?', 'I do not have to answer that.', 'Around.'],
    r: { warm: ['You do not have to. Just making conversation.'], plain: ['Fair enough.'], hard: ['It matters because I am asking.'], edge: ['It is a simple question. Hands.'], tired: ['Suit yourself.'] },
    b: { warm: ['... I am going home. Alright? I am just going home.'], hard: ['Am I being detained? Then write your ticket.'], '': ['Can I go?'] } },
];
// for those who are not telling it as it is
export const LIES = {
  stolen: [
    { a: ['Home. It is my cousin\'s car. I borrow it all the time.'], r: { warm: ['What is your cousin\'s name?'], plain: ['And your cousin is called?'], hard: ['Name. The cousin.'], edge: ['Whose car? Whose name is on it?'], tired: ['Right. What does the cousin go by?'] }, b: { '': ['Uh. Steve. Steven. Steve.'] } },
    { a: ['Just taking it to get washed.'], r: { warm: ['At this hour? Where is open?'], plain: ['Nothing is open, though.'], hard: ['At night.'], edge: ['Where is the key? Why is there no key in that?'], tired: ['At night. Sure.'] }, b: { '': ['There is a place. It is a... it is like a night place.'] } },
  ],
  warrant: [
    { a: ['Just heading home. Nowhere special. Is this going to take long?'], r: { warm: ['Couple of minutes. You in a hurry?'], plain: ['Not long. Is this your current address?'], hard: ['As long as it takes.'], edge: ['Why do you keep looking at the mirror?'], tired: ['You and me both want it over with.'] }, b: { '': ['No. No, it is fine. I just, it is fine.', 'I moved. A while ago. I keep meaning to change it.'] } },
    { a: ['My brother has my license. I can give you a name, is that okay?'], r: { warm: ['Sure. How do you spell it?'], plain: ['Name and date of birth.'], hard: ['Your brother has your license.'], edge: ['What is your name? Your name, right now.'], tired: ['Go on, then.'] }, b: { '': ['It is, uh. With a K. No. With a C.'] } },
  ],
  robber: [
    { a: ['Nothing. Nowhere. What is this about?'], r: { warm: ['Just hang on for me a second. What is in the bag?'], plain: ['What is in the bag there?'], hard: ['The bag. What is in it?'], edge: ['Do not touch the bag! Leave the bag!'], tired: ['What is in the bag?'] }, b: { '': ['Laundry.', 'It is just clothes, man.'] } },
  ],
  drunk: [
    { a: ['Hooome. It is that way. Or that way.'], r: { warm: ['Alright. Let us sort that out together. Look at me a second.'], plain: ['Do you know what street you are on?'], hard: ['You do not even know what street this is.'], edge: ['Turn the engine off. Turn it off. Okay.'], tired: ['Oh boy.'] }, b: { '': ['I love this street.', 'It is a trick question. It is a trick question, right?'] } },
    { a: ['I am my own designated driver. That is called being responsible.'], r: { warm: ['I do not think that is how it works.'], plain: ['And who was drinking?'], hard: ['That is not what that means.'], edge: ['Keep your hands there. Do not lean on the horn. Thank you.'], tired: ['I am too old for this.'] }, b: { '': ['... Also me.'] } },
  ],
};
// what is asked, to begin with
export const ASK = {
  warm: ['So where are you off to tonight?', 'Where are you headed?'], plain: ['Where are you coming from tonight?', 'Where are you headed?'], hard: ['Where are you going in such a hurry?', 'Where to?'],
  edge: ['Where are you going? Anybody else in the car?', 'Is there anything in the car I should know about? No? Where are you headed?'], tired: ['Where are we going tonight?', 'Long way from home?'],
};
// the desk that looks people up
export const ASKBY = {
  plain: ['And you, ma\'am or sir, do you have ID on you?', 'Passenger, can I see some ID as well?'], warm: ['Mind if I see your ID too? Just routine.'],
  hard: ['You too. ID.'], edge: ['You, in the passenger seat. Hands up here. ID?'], tired: ['ID from you as well, please.'],
};
export const DESK = {
  ask: ['Unit {u}, 10-28 on plate {p}.', 'Unit {u}, 10-27 and 10-29 on {f}.', 'Records, 10-27, 10-29, last name {n}, first name {i}.'],
  clean: ['Unit {u}, {n} comes back clean. No wants.', 'Clean license, no history, Unit {u}.', 'Nothing on {n}. Have a good one, Unit {u}.', '{n} is valid, one parking ticket from last spring.'],
  warrant: ['Unit {u}, are you alone? {n} has an active warrant. {x}.', 'Unit {u}, use caution. {n} is wanted: {x}.'],
  stolen: ['Unit {u}, that vehicle is reported stolen. Repeat, stolen.', 'That is a hit, Unit {u}. Taken off Foundry this afternoon.'],
  suspended: ['Unit {u}, {n} is suspended. Repeat, license is suspended.', 'That license is no good, Unit {u}. Suspended since spring.'],
  lapsed: ['Unit {u}, the license on {n} has expired.', '{n} expired a while back, Unit {u}. No wants.'],
  none: ['Unit {u}, I have no license on file for that name.', 'Nothing issued to {n}, Unit {u}. No license.'],
  borrowed: ['Unit {u}, car comes back to {o}. Not reported. {n} is clean.', 'Registered to {o}, Unit {u}. Your driver is valid.'],
  expired: ['Registration ran out in the spring, Unit {u}. Otherwise clean.'],
};
// to themselves, back in the car (nobody hears it but whoever watches)
export const ALONE = {
  warm: ['Nice one. That was a nice one.', 'Alright. Coffee after the next one.', 'Good people. See, there are good people.'],
  plain: ['Okay. Next.', 'That went fine.', 'Alright. Back at it.'],
  hard: ['Every night. Every single night.', 'Unbelievable.', 'People.'],
  edge: ['Okay. Breathe. It was a wallet. It was just a wallet.', 'My hands are shaking. Why are my hands shaking.', 'It is fine. It is fine. Nothing happened.'],
  tired: ['Three more hours.', 'I am getting too old for the walking part.', 'If I close my eyes for one second... no.'],
  drew: ['I almost... no. No. Do not think about it.', 'He had a kid\'s seat in the back. I did not even see it.'],
  shot: ['...', 'I can still hear it.', 'I did not hear myself yelling. Was I yelling?', 'Okay. Okay. Okay. Okay.'],
  lost: ['Damn it.', 'I had them. I had them.'],
};
// two officers at a kerb
export const PAIR = {
  come: [['You good?', { warm: 'Better now. Thanks for coming.', plain: 'Yeah. Just being careful.', hard: 'I had it.', edge: 'I do not like this one. Watch his hands.', tired: 'Ask me at six.' }], ['What have we got?', { warm: 'Nothing we cannot handle.', plain: 'One driver. Watch the passenger side.', hard: 'Somebody who thinks he is clever.', edge: 'I do not know yet. Stay there. Stay there.', tired: 'The usual.' }]],
  shot: [['Are you hit? Look at me. Are you hit?', { '': 'No. No, I do not think so.' }], ['Hey. Hey! It is over. Put it away.', { '': 'He just... he just pulled it.' }]],
};
// Two people on a pavement: turns of [who (0, 1, or 'O' for the officer), what], the officer's by tone where it matters
export const ROWS = [
  [[0, 'Nine years! Nine years I have parked there!'], [1, 'It is a public street!'], ['O', { warm: 'Okay, okay. Whose car is where?', plain: 'Is this about a parking space?', hard: 'You called us out for a parking space.', edge: 'Step back from each other. Both of you. Step back.', tired: 'Parking. It is parking. Of course it is.' }], [0, 'He put a cone in it. A cone!'], [1, 'She put a chair in it first!'], ['O', { warm: 'Tell you what. Odd days, even days. Shake on it?', plain: 'No cones, no chairs. First one there gets it.', hard: 'I see one more cone and I am towing you both.', edge: 'Okay. Just, go inside. Please, go inside.', tired: 'Nobody parks there. There. Solved.' }]],
  [[0, 'You said Friday! It is not Friday!'], [1, 'I said a Friday!'], ['O', { warm: 'Hey, hey. How much are we talking?', plain: 'What is owed here?', hard: 'Lower your voices. Both of you.', edge: 'Hands out of your pockets! Thank you.', tired: 'Money or love? It is always one of them.' }], [0, 'Forty dollars. Since March.'], [1, 'I have it! I have it at home!'], ['O', { warm: 'So let us all walk over and get it.', plain: 'Then go and get it. We are done here.', hard: 'Then go home and get it. Now.', edge: 'Good. Go. Both of you, different ways.', tired: 'I would give you the forty to go to bed.' }]],
  [[0, 'He has been following me for two blocks!'], [1, 'You dropped your phone! I am trying to give you your phone!'], ['O', { warm: 'Alright, everybody breathe. Is that your phone?', plain: 'Let me see the phone.', hard: 'You. Over there. Phone, in my hand.', edge: 'Put it down on the ground! Slowly! Okay. Okay, it is a phone.', tired: 'Is it her phone?' }], [0, '... That is my phone.'], [1, 'Thank you! That is all I wanted to say!'], ['O', { warm: 'Then I think somebody owes somebody a coffee.', plain: 'Everybody good? Good.', hard: 'Next time, shout "phone".', edge: 'Okay. That is fine. That is all fine. Go home.', tired: 'I love a happy ending. Good night.' }]],
  [[0, 'She sold my drum kit! She sold it!'], [1, 'It was in my living room for three years!'], ['O', { warm: 'Three years is a long time for a drum kit.', plain: 'You two live together?', hard: 'Is anybody hurt? No? Then keep it down.', edge: 'Did he put his hands on you? Did anybody touch anybody?', tired: 'Three years. In the living room.' }], [0, 'We are on at ten! What am I supposed to play, a table?'], [1, 'It would sound the same!'], ['O', { warm: 'Go to your show. Talk about it tomorrow.', plain: 'That is a civil matter. Take it to small claims.', hard: 'One of you walks that way, one of you walks this way. Now.', edge: 'Separate. Please. Just separate.', tired: 'She has a point. Good night, folks.' }]],
  [[0, 'He keyed my car! Look at it!'], [1, 'I tripped! I tripped with my keys out!'], ['O', { warm: 'Along the whole door?', plain: 'Did anybody see it happen?', hard: 'You tripped. For six feet.', edge: 'Put the keys away. Put them away!', tired: 'You tripped the length of a car.' }], [0, 'It says "jerk"! It is spelled!'], [1, 'I tripped a lot!'], ['O', { warm: 'Swap insurance, both of you. And you, say you are sorry.', plain: 'I will write it up. You can file on Monday.', hard: 'You are paying for that door. Write down your name.', edge: 'I will take a report. Just stand apart while I write.', tired: 'I have to write "tripped" in a report now.' }]],
  [[0, 'It is midnight! There is a baby!'], [1, 'It is ten! And it is a birthday!'], ['O', { warm: 'Whose birthday? Well, happy birthday. Turn it down for me?', plain: 'The ordinance is ten. It is ten. Turn it down.', hard: 'Music off. Party is over.', edge: 'How many people are in there? Okay. Just turn it off.', tired: 'I can hear it from here. So can the baby.' }], [1, 'There is cake. Do you want cake?'], ['O', { warm: 'I do. I am not allowed. But I do.', plain: 'No, thank you. Good night.', hard: 'No.', edge: 'No. No, I am alright. Thank you.', tired: '... What kind of cake?' }]],
];
export const WRECKS = [
  [['O', { warm: 'Is everybody okay? Anybody hurt?', plain: 'Anybody hurt?', hard: 'Anybody hurt? No? Out of the road.', edge: 'Is that fuel? Do I smell fuel? Step away from the cars.', tired: 'Everybody in one piece?' }], [0, 'He stopped! In the middle of the road, he just stopped!'], [1, 'There was a duck!'], ['O', { warm: 'Did the duck make it?', plain: 'A duck.', hard: 'You want me to write that down? A duck?', edge: 'Where is the... okay. A duck. Okay.', tired: 'It has been a long night for me to hear about a duck.' }], [1, 'She had babies with her!'], [0, '... Oh. Well. You should have said there were babies.']],
  [['O', { warm: 'Hey. Sit down a second. Did you hit your head?', plain: 'Everybody alright? Who was in front?', hard: 'Licenses. Both of you.', edge: 'Nobody move the cars. Are you bleeding? Let me see.', tired: 'Alright. Who hit who?' }], [0, 'I looked down for one second. One second.'], [1, 'My neck is fine. That is a brand new car. It is four days old.'], ['O', { warm: 'Cars can be fixed. You two did good just standing here.', plain: 'Swap details. The tow is on its way.', hard: 'One second is all it takes. Sign here.', edge: 'Okay. Okay, everybody is fine. That is good. That is good.', tired: 'Four days. That hurts even me.' }], [0, 'I am so sorry. I am really so sorry.']],
];
