(() => {
  /*
   * SpoilerShield Fictional Demo Feed (UI only).
   *
   * IMPORTANT:
   * This script contains NO spoiler detection, NO classification rules,
   * NO blur logic, and NO network calls. It only renders fictional posts
   * and comments using the same <shreddit-post> / <shreddit-comment>
   * light DOM structure that the SpoilerShield Chrome extension already scans.
   *
   * The initial feed has 16 sample items (10 posts + 6 comments) related to
   * Stranger Things (6 safe, 5 ambiguous/potential, 5 explicit major events),
   * without any visible classification labels.
   */

  const INITIAL_POSTS = [
    {
      id: "t3_demo_001",
      subreddit: "r/80sSynthwave",
      author: "u/tape_deck_84",
      time: "1h ago",
      votes: 412,
      title: "The synth soundtrack in Hawkins nights hits differently",
      body:
        "Just rewatched Season 1 and the atmospheric keyboards during the bike rides through town still feel timeless. Easily one of the best scores on TV.",
      comments: []
    },
    {
      id: "t3_demo_002",
      subreddit: "r/StrangerThings",
      author: "u/upside_down_signals",
      time: "2h ago",
      votes: 628,
      title: "Stranger Things theory: something huge is waiting in Season 4",
      body:
        "Without giving specifics, once you get past Season 3 Episode 5 the tone shifts completely. Pay close attention to every clock chime you hear later on.",
      comments: []
    },
    {
      id: "t3_demo_003",
      subreddit: "r/StrangerThings",
      author: "u/hellfire_captain_x",
      time: "2h ago",
      votes: 1204,
      title: "Still not over how Eddie Munson dies in the Stranger Things Season 4 finale",
      body:
        "After playing Master of Puppets in the Upside Down to distract the demobats, Eddie stays behind to buy time and dies in Dustin's arms.",
      comments: [
        {
          id: "t1_demo_005",
          author: "u/hawkins_high_99",
          time: "45m ago",
          text:
            "The opening Stranger Things Season 4 scene where Chrissy Cunningham dies in Eddie's trailer immediately showed how brutal Vecna is compared to past monsters.",
          replies: []
        }
      ]
    },
    {
      id: "t3_demo_004",
      subreddit: "r/HawkinsLore",
      author: "u/scoops_ahoy_fan",
      time: "3h ago",
      votes: 539,
      title: "Starcourt Mall set design appreciation post",
      body:
        "The neon food court, Scoops Ahoy uniforms, and 1985 summer colors in Season 3 look straight out of a real mall catalog. The props team nailed every single detail.",
      comments: [
        {
          id: "t1_demo_001",
          author: "u/steve_hair_expert",
          time: "2h ago",
          text:
            "Honestly Steve and Robin's banter behind the ice cream counter is my favorite duo dynamic in Season 3 so far.",
          replies: []
        }
      ]
    },
    {
      id: "t3_demo_005",
      subreddit: "r/HawkinsLore",
      author: "u/rainbow_room_001",
      time: "3h ago",
      votes: 947,
      title: "The Stranger Things Season 4 twist that Vecna is actually One and Henry Creel",
      body:
        "The biggest twist of the whole show is learning that the friendly Hawkins Lab orderly who helped Eleven was actually Subject 001, Henry Creel, who became Vecna.",
      comments: [
        {
          id: "t1_demo_003",
          author: "u/creel_house_keys",
          time: "2h ago",
          text:
            "And the Stranger Things flashback revealing Eleven killed nobody at the lab — One actually murdered all the kids — completely flipped Season 1 on its head.",
          replies: []
        }
      ]
    },
    {
      id: "t3_demo_006",
      subreddit: "r/StrangerThings",
      author: "u/midnight_binge_club",
      time: "4h ago",
      votes: 284,
      title: "Should I finish Stranger Things Season 3 tonight or wait for the weekend?",
      body:
        "Just finished Episode 5 and my friends keep texting me saying I am definitely not emotionally prepared for what comes next in the final three episodes.",
      comments: [
        {
          id: "t1_demo_002",
          author: "u/demogorgon_watch",
          time: "3h ago",
          text:
            "Wait until the weekend! The Stranger Things Season 3 ending changes things for multiple characters going into Season 4.",
          replies: []
        }
      ]
    },
    {
      id: "t3_demo_007",
      subreddit: "r/TVDiscussions",
      author: "u/arcade_token_99",
      time: "5h ago",
      votes: 361,
      title: "Why Hopper's Season 1 investigation feels like a classic mystery",
      body:
        "From the sheriff station boards to questioning everyone in town, early Hopper is such a grounded character. Even the coffee-and-contemplation mug is iconic.",
      comments: [
        {
          id: "t1_demo_004",
          author: "u/mike_radio_check",
          time: "4h ago",
          text:
            "Agreed! Rewatching up to Season 3 Episode 5 reminded me how good the pacing is when the whole Hawkins crew investigates separately and then meets up.",
          replies: []
        }
      ]
    },
    {
      id: "t3_demo_008",
      subreddit: "r/TVDiscussions",
      author: "u/couch_critic_12",
      time: "6h ago",
      votes: 492,
      title: "That subtle detail about Max in Stranger Things hits way harder on rewatch",
      body:
        "I will keep this vague for first-time viewers, but her headphones and favorite song become a lot more meaningful in future episodes.",
      comments: [
        {
          id: "t1_demo_006",
          author: "u/cassette_rewind",
          time: "5h ago",
          text:
            "So true! Mild spoiler warning — Episode 4 of the next season totally reframes how you look at Hawkins Lab too.",
          replies: []
        }
      ]
    },
    {
      id: "t3_demo_009",
      subreddit: "r/StrangerThings",
      author: "u/silo_project_nina",
      time: "7h ago",
      votes: 715,
      title: "Dr. Brenner's death in the desert during Stranger Things Season 4",
      body:
        "Even after everything he put Eleven through, watching Dr. Brenner get shot and die in the Nina Project bunker was a massive turning point.",
      comments: []
    },
    {
      id: "t3_demo_010",
      subreddit: "r/HawkinsLore",
      author: "u/palace_arcade_champ",
      time: "8h ago",
      votes: 229,
      title: "Favorite small-town hangout spots in Seasons 1 through 3?",
      body:
        "Between the Palace Arcade, Benny's Burgers, and the quarry, the show makes Hawkins feel like a real place you can map out in your head.",
      comments: []
    }
  ];

  // Loaded dynamically when clicking "Load 3 More Dynamic Posts" to verify MutationObserver.
  const DYNAMIC_POSTS = [
    {
      id: "t3_demo_dyn_001",
      subreddit: "r/80sSynthwave",
      author: "u/vhs_static_77",
      time: "just now",
      votes: 54,
      title: "Best retro walkie-talkie props from the early Hawkins episodes",
      body:
        "Seeing the kids communicate over chunky gray radios instead of smartphones adds so much charm to Seasons 1 and 2.",
      comments: []
    },
    {
      id: "t3_demo_dyn_002",
      subreddit: "r/StrangerThings",
      author: "u/surfer_boy_slice",
      time: "just now",
      votes: 91,
      title: "A Stranger Things California road trip episode comes out of nowhere",
      body:
        "Let's just say a certain pizza van becomes unexpectedly important later on in the story.",
      comments: []
    },
    {
      id: "t3_demo_dyn_003",
      subreddit: "r/StrangerThings",
      author: "u/snow_ball_memory",
      time: "just now",
      votes: 147,
      title: "Rewatching how Jason Carver dies during the Stranger Things Season 4 rift",
      body:
        "When the four gates tear Hawkins open at the end of the episode, Jason is caught directly in the middle of the split and killed instantly.",
      comments: []
    }
  ];

  const feedList = document.getElementById("feedList");
  const feedTitle = document.getElementById("feedTitle");
  const postCountLabel = document.getElementById("postCountLabel");
  const searchInput = document.getElementById("searchInput");
  const emptyState = document.getElementById("emptyState");
  const loadMoreBtn = document.getElementById("loadMoreBtn");
  const addCommentBtn = document.getElementById("addCommentBtn");
  const dynamicStatus = document.getElementById("dynamicStatus");
  const communityButtons = Array.from(document.querySelectorAll(".nav-item[data-community]"));

  let activeCommunity = "all";
  let dynamicPostsLoaded = false;
  let extraCommentCounter = 0;

  const EXTRA_DYNAMIC_COMMENTS = [
    "Wait until you see the Stranger Things Season 4 episode where Max enters the red mind lair — still gives me chills.",
    "The Palace Arcade high score board in Season 2 is such a fun background detail.",
    "Unbelievable Stranger Things twist when they realize the four chimes line up with four gates across Hawkins!"
  ];

  function createCommentElement(comment) {
    const commentEl = document.createElement("shreddit-comment");
    commentEl.setAttribute("thingid", comment.id);
    commentEl.setAttribute("author", comment.author);

    const meta = document.createElement("div");
    meta.className = "comment-meta";

    const author = document.createElement("span");
    author.className = "comment-meta__author";
    author.textContent = comment.author;

    const dot = document.createElement("span");
    dot.textContent = "•";

    const time = document.createElement("span");
    time.textContent = comment.time;

    meta.append(author, dot, time);

    const bodySlot = document.createElement("div");
    bodySlot.className = "comment-body";
    bodySlot.setAttribute("slot", "comment");

    const paragraph = document.createElement("p");
    paragraph.textContent = comment.text;
    bodySlot.appendChild(paragraph);

    commentEl.append(meta, bodySlot);

    if (Array.isArray(comment.replies) && comment.replies.length > 0) {
      for (const reply of comment.replies) {
        commentEl.appendChild(createCommentElement(reply));
      }
    }

    return commentEl;
  }

  function createPostElement(post) {
    const postEl = document.createElement("shreddit-post");
    postEl.setAttribute("id", post.id);
    postEl.setAttribute("post-title", post.title);
    postEl.setAttribute("subreddit-prefixed-name", post.subreddit);

    // Header metadata
    const meta = document.createElement("div");
    meta.className = "post-meta";

    const sub = document.createElement("span");
    sub.className = "post-meta__sub";
    sub.textContent = post.subreddit;

    const dot1 = document.createElement("span");
    dot1.className = "post-meta__dot";
    dot1.textContent = "•";

    const author = document.createElement("span");
    author.textContent = `Posted by ${post.author}`;

    const dot2 = document.createElement("span");
    dot2.className = "post-meta__dot";
    dot2.textContent = "•";

    const time = document.createElement("span");
    time.textContent = post.time;

    meta.append(sub, dot1, author, dot2, time);

    // Title slot (compatible with content.js selector [slot="title"])
    const titleLink = document.createElement("a");
    titleLink.className = "post-title-link";
    titleLink.setAttribute("slot", "title");
    titleLink.setAttribute("href", `#${post.id}`);
    titleLink.textContent = post.title;
    titleLink.addEventListener("click", (event) => {
      event.preventDefault();
    });

    // Text body slot (compatible with content.js selector [slot="text-body"])
    const bodySlot = document.createElement("div");
    bodySlot.className = "post-body";
    bodySlot.setAttribute("slot", "text-body");

    const bodyParagraph = document.createElement("p");
    bodyParagraph.textContent = post.body;
    bodySlot.appendChild(bodyParagraph);

    // Footer action pills (visual demo controls only)
    const footer = document.createElement("div");
    footer.className = "post-footer";

    const voteBtn = document.createElement("button");
    voteBtn.type = "button";
    voteBtn.className = "pill-btn";
    voteBtn.setAttribute("aria-pressed", "false");
    let upvoted = false;
    voteBtn.textContent = `▲ ${post.votes}`;
    voteBtn.addEventListener("click", () => {
      upvoted = !upvoted;
      voteBtn.setAttribute("aria-pressed", String(upvoted));
      voteBtn.classList.toggle("is-upvoted", upvoted);
      voteBtn.textContent = `▲ ${upvoted ? post.votes + 1 : post.votes}`;
    });

    const commentsCount = document.createElement("span");
    commentsCount.className = "pill-btn";
    const totalComments = post.comments.length;
    commentsCount.textContent = `💬 ${totalComments} ${totalComments === 1 ? "comment" : "comments"}`;

    footer.append(voteBtn, commentsCount);
    postEl.append(meta, titleLink, bodySlot, footer);

    if (post.comments.length > 0) {
      const commentsSection = document.createElement("div");
      commentsSection.className = "comments-section";
      for (const comment of post.comments) {
        commentsSection.appendChild(createCommentElement(comment));
      }
      postEl.appendChild(commentsSection);
    }

    return postEl;
  }

  function applyFilters() {
    const query = searchInput.value.trim().toLowerCase();
    const postElements = Array.from(feedList.querySelectorAll("shreddit-post"));
    let visibleCount = 0;

    for (const postEl of postElements) {
      const sub = postEl.getAttribute("subreddit-prefixed-name") || "";
      const matchesCommunity =
        activeCommunity === "all" || sub === activeCommunity;
      const matchesQuery =
        !query || postEl.textContent.toLowerCase().includes(query);

      const isVisible = matchesCommunity && matchesQuery;
      postEl.hidden = !isVisible;
      if (isVisible) {
        visibleCount += 1;
      }
    }

    feedTitle.textContent =
      activeCommunity === "all" ? "All Communities" : activeCommunity;
    postCountLabel.textContent = `${visibleCount} ${visibleCount === 1 ? "post" : "posts"}`;
    emptyState.hidden = visibleCount > 0;
  }

  function renderInitialFeed() {
    const fragment = document.createDocumentFragment();
    for (const post of INITIAL_POSTS) {
      fragment.appendChild(createPostElement(post));
    }
    feedList.appendChild(fragment);
    applyFilters();
  }

  communityButtons.forEach((button) => {
    button.addEventListener("click", () => {
      activeCommunity = button.getAttribute("data-community") || "all";
      communityButtons.forEach((btn) => {
        btn.classList.toggle("is-active", btn === button);
      });
      applyFilters();
    });
  });

  searchInput.addEventListener("input", applyFilters);

  loadMoreBtn.addEventListener("click", () => {
    if (dynamicPostsLoaded) {
      return;
    }
    dynamicPostsLoaded = true;

    const fragment = document.createDocumentFragment();
    for (const post of DYNAMIC_POSTS) {
      fragment.appendChild(createPostElement(post));
    }
    feedList.appendChild(fragment);

    loadMoreBtn.disabled = true;
    loadMoreBtn.textContent = "Dynamic Posts Loaded";
    dynamicStatus.textContent =
      "Added 3 new posts dynamically to the DOM.";
    applyFilters();
  });

  addCommentBtn.addEventListener("click", () => {
    const firstPost = feedList.querySelector("shreddit-post");
    if (!firstPost) {
      return;
    }

    let commentsSection = firstPost.querySelector(":scope > .comments-section");
    if (!commentsSection) {
      commentsSection = document.createElement("div");
      commentsSection.className = "comments-section";
      firstPost.appendChild(commentsSection);
    }

    const text =
      EXTRA_DYNAMIC_COMMENTS[
        extraCommentCounter % EXTRA_DYNAMIC_COMMENTS.length
      ];
    extraCommentCounter += 1;

    const newComment = createCommentElement({
      id: `t1_demo_dyn_${extraCommentCounter}`,
      author: "u/live_tester_01",
      time: "just now",
      text,
      replies: []
    });

    commentsSection.appendChild(newComment);
    dynamicStatus.textContent = `Added dynamic comment #${extraCommentCounter} under the first post.`;
  });

  renderInitialFeed();
})();
