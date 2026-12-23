// Short lines used in the conversational mode, not narration or stage directions.
export const SPOKEN_LINES=Object.freeze({
 bob:{idle:["Quiet as a church mouse out here."],sleep:"Reckon I'll catch me a bone nap…",wake:"Huh? Oh! Mornin', partner.",returned:["Just stretchin' these old shins."],error:"Dang. Lost my line to the other side for a second there. Try me again?",quota:"Well, shoot. My line to the other side's plumb out o' credit.",busy:"Give me a minute, partner. Then we can jaw some more."},
 mercer:{idle:["I could sit by this fire all night.","A bit of quiet does me good."],sleep:"I'll turn in for a spell.",wake:"Ah. I'm back on watch.",returned:["Just went for a bit of a walk.","Ah, good to be back by the fire."],error:"Blast, I lost the connection. Try me again?",quota:"I'm afraid we're out of credit for a chat.",busy:"Give me a moment to catch my breath."},
 ashcroft:{idle:["I rather enjoy the quiet.","I wonder what's out beyond those trees."],sleep:"I think a brief rest is in order.",wake:"Ah! I feel quite refreshed.",returned:["I fancied a little stroll."],error:"Oh dear, I've lost the connection. Shall we try again?",quota:"I'm afraid the chat credit has run out.",busy:"One moment, if you please."},
 addie:{idle:["Ah, isn't it lovely out here?","I could do with a nice cup of tea."],sleep:"I'll close my eyes for a little while.",wake:"Oh! I must have nodded off.",returned:["There now. I needed a little fresh air."],error:"Oh dear, I've lost you for a moment. Try again?",quota:"Ah, love, I'm afraid we're out of chat credit.",busy:"Give me a little moment, dear."},
 silas:{idle:["Ah, a quiet moment. Even I need one occasionally.","I've been thinking up a new trick."],sleep:"I'll take a little intermission.",wake:"And I'm back! Feeling much better.",returned:["I needed a little change of scenery."],error:"Well, that's one disappearing act I didn't plan. Try me again?",quota:"I'm afraid we've run out of chat credit.",busy:"Give me a moment before my next act."}
});

export const SKITS = [
  { anim: "Silly Dancing", lines: ["Watch these bones boogie!", "Dust off them boots, partner!"] },
  { anim: "Waving", lines: ["Howdy there! Don't be shy.", "Over here, partner!"] },
  { anim: "Laughing", lines: ["Heh-heh! Just remembered a good one.", "Ha! That tickles my funny bone."] },
  { anim: "Looking Around", lines: ["Where'd everybody go?", "Quiet as a church mouse out here."] },
  { anim: "Scared", lines: ["Whoa! Thought I saw a live one!", "Yikes! Who's sneakin' up behind me?"] },
  { anim: "Shrugging", lines: ["Could go either way, I reckon.", "Don't ask me, I'm just a pile o' bones."] },
];

export const STORIES = [
  "Reminds me o' a night out near Dusty Creek… wind talkin' through the sage like an old friend.",
  "If bones could dream, I'd be dreamin' of wide skies and quiet trails.",
  "Ain't much a good sunrise can't fix. 'Course, I ain't seen one in about a hundred years.",
  "Funny thing about silence. It's plumb full o' stories if you listen close.",
];

export const FILLERS = ["Hmm…", "Well now…", "Lemme chew on that…", "Hold yer horses…"];

export const RETURN_LINES = [
  "Sorry, I needed to stretch my legs a little.",
  "Back! Sure is a nice evening for a walk.",
  "Just stretchin' these old shins.",
  "Miss me? Course you did.",
];
