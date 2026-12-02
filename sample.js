/* Example session written from the Week 8 MA slides. Learner questions are made up. */
window.SAMPLE = {
  topic: "Week 8 · ‘Open’ as a movement",
  lines: [
    ["00:01:05","Tutor","Evening all, and welcome to those joining online. Tonight is Week 8: ‘open’ as a movement."],
    ["00:01:40","Tutor","Four questions tonight. What is open? What is distributed learning? And how do we evaluate change? All of it feeds LO2, your intervention proposal."],
    ["00:02:25","Tutor","Our two key thinkers are Ivan Illich and Aaron Swartz. Swartz campaigned for open access to research, and paid a heavy price for it."],
    ["00:03:10","Tutor","Let's start with Illich. In Deschooling Society, from 1971, he argues that school teaches us to confuse teaching with learning."],
    ["00:03:55","Tutor","He also says we confuse a diploma with competence. That one should land with anyone who's taught in vocational education."],
    ["00:04:40","Tutor","So where do we actually learn? Mostly in informal spaces: at work, at home, online, from each other."],
    ["00:05:30","Tutor","Illich said a good educational system should do three things. First, give everyone who wants to learn access to resources at any time in their lives."],
    ["00:06:10","Tutor","Second, empower anyone who wants to share what they know. Third, give people the chance to challenge things in public."],
    ["00:06:55","Tutor","That's really the essence of the open movement. It takes in open source software, open publishing of journals, and for us, open educational resources."],
    ["00:07:40","Tutor","Have a look at OER World Map and OER Commons. They're both directories of open educational resources you can use and adapt."],
    ["00:08:20","Tutor","Quick question for the room and online: what do you think ‘open’ means in your own setting? Put it in the panel."],
    ["00:09:15","Tutor","Now distributed learning. Illich backed giving people tape recorders rather than television in Latin America."],
    ["00:10:00","Tutor","The point was two-way: everyone could record, keep and share their own stories, not just receive broadcasts."],
    ["00:10:45","Tutor","This was before the internet, and it was opposed, because connecting people to each other is powerful."],
    ["00:11:30","Tutor","Today we'd call that digital storytelling and heritage preservation."],
    ["00:12:15","Tutor","And there are alternative learning models built around hubs and networks: Khan Academy, Duolingo, YouTube, MOOCs, FutureLearn. What else would you add?"],
    ["00:13:20","Tutor","Linking to the assignment. Your intervention can be anything from your syllabus, or something informal."],
    ["00:14:05","Tutor","Examples: staying safe online, a cultural event from your community, budgeting for young adults, a recipe and its origins, trusting the news."],
    ["00:14:50","Tutor","Literally anything, as long as you can justify it as learning and present it in a digital format. And the digital format really can be anything."],
    ["00:15:40","Tutor","Next, theories of change. Do a search on theories of change in learning and teaching with technology."],
    ["00:16:25","Tutor","Go beyond SAMR. Look at Salmon's five-stage model, or anything else you find that fits your context."],
    ["00:17:10","Tutor","Then the key question: how can we evaluate whether anything actually changed because of our intervention?"],
    ["00:18:00","Tutor","Before next week, find the proposal planning template, and the guide and planning document in Files on Canvas."],
    ["00:18:45","Tutor","Have a go at starting your plan and think about your reading. You present on December the 10th, with tutorials next week."],
    ["00:19:30","Tutor","Next week is a writing workshop, or there's the Walsall College conference with a keynote on AI in assessment."]
  ],
  terms: {
    "deschooling":"Illich's idea that formal schooling isn't the only, or best, route to learning, and that society over-relies on it.",
    "open movement":"A wider movement for free access and sharing: open source software, open-access journals and open educational resources.",
    "open educational resources":"Teaching and learning materials that are free to use, adapt and share, such as those on OER Commons.",
    "open access":"Research that anyone can read for free, without a paywall. Aaron Swartz campaigned for this.",
    "informal spaces":"Places we learn outside formal education: work, home, online communities, each other.",
    "distributed learning":"Learning spread across people and networks rather than delivered from one central place, like Illich's tape recorders.",
    "digital storytelling":"Using digital media to record and share personal or community stories.",
    "heritage preservation":"Recording and keeping a community's culture and stories so they aren't lost.",
    "hubs and networks":"Learning models built around connections between people and resources: Khan Academy, Duolingo, MOOCs.",
    "moocs":"Massive Open Online Courses: free or low-cost online courses open to anyone, such as on FutureLearn.",
    "samr":"A model of technology use: Substitution, Augmentation, Modification, Redefinition.",
    "salmon's five-stage model":"Gilly Salmon's model for online learning: access and motivation, socialisation, information exchange, knowledge construction, development.",
    "theories of change":"Explanations of how and why an intervention is expected to lead to a result. They help you plan and evaluate.",
    "intervention":"The digital learning change you are proposing for LO2, in a context you choose."
  },
  checkpoints: {
    2:"Week 8 asks: what is open, what is distributed learning, and how do we evaluate change? It feeds the LO2 intervention proposal.",
    5:"Illich (Deschooling Society, 1971): school makes us confuse teaching with learning and a diploma with competence. Most learning happens in informal spaces.",
    9:"Illich's three purposes (access, sharing, public challenge) sum up the open movement: open source, open access and open educational resources.",
    15:"Distributed learning: Illich's tape recorders let people record and share their own stories. Today's version: digital storytelling and hubs like Khan Academy and MOOCs.",
    18:"Assignment: the intervention can be formal or informal, on any topic, as long as it's justified as learning and presented digitally.",
    21:"Theories of change: go beyond SAMR (e.g. Salmon's five-stage model) and plan how you'll evaluate whether anything changed.",
    24:"Next steps: planning template and guide on Canvas, tutorials next week, presentations on 10 December."
  },
  incoming: [
    {at:4, who:"Online learner", text:"Is Illich saying qualifications are pointless?", cluster:"deschooling"},
    {at:5, who:"In the room", text:"How does deschooling fit with apprenticeships, which are quite formal?", cluster:"deschooling"},
    {at:9, who:"Online learner", text:"Can I use open educational resources in my intervention or does it have to be my own material?", cluster:"open educational resources"},
    {at:11, who:"Online learner", text:"Sorry, my sound dropped. What was the bit about tape recorders?", cluster:"distributed learning"},
    {at:16, who:"In the room", text:"Does the intervention have to be with my own learners?", cluster:"intervention"},
    {at:17, who:"Online learner", text:"Could the intervention be a podcast?", cluster:"intervention"},
    {at:21, who:"Online learner", text:"Is Salmon's model only for online courses?", cluster:"salmon's five-stage model"},
    {at:22, who:"Online learner", text:"Where exactly is the planning template on Canvas?", cluster:"planning template"}
  ],
  /* pretend learners tapping Clarify: line index → term (fills the "Asked to clarify" bubbles in the example) */
  clarifies: [[4,"deschooling"],[5,"deschooling"],[7,"deschooling"],[9,"open educational resources"],[12,"distributed learning"],[13,"distributed learning"],
              [14,"distributed learning"],[15,"distributed learning"],[16,"intervention"],[20,"samr"],[21,"theories of change"],[22,"theories of change"],[23,"salmon's five-stage model"]],
  checks: [
    {upTo:12, items:[
      {q:"According to Illich, school teaches us to confuse teaching with…", o:["Assessment","Learning","Discipline","Technology"], a:1},
      {q:"Which of these is part of the open movement as described tonight?", o:["Paywalled journals","Open educational resources","Licensed exam boards","Closed VLEs"], a:1},
      {q:"Why did Illich prefer tape recorders to television?", o:["They were cheaper to broadcast","They let everyone record and share their own stories","They had better sound","Governments supported them"], a:1}
    ]},
    {upTo:99, items:[
      {q:"For the LO2 intervention, the topic must be…", o:["From the formal syllabus only","Justified as learning and presented digitally","About AI","A MOOC"], a:1},
      {q:"Which model were you asked to look beyond SAMR to?", o:["Bloom's taxonomy","Salmon's five-stage model","Maslow's hierarchy","Kolb's cycle"], a:1},
      {q:"When do you present your proposal?", o:["Next week","10 December","After Christmas","At the Walsall conference"], a:1}
    ]}
  ]
};
