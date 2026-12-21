/* 꼬마 킥보드 탐험대 — 보물섬 대모험 : 월드·스테이지 데이터 (build_stages.py 가 생성 및 검증) */
/* 방향은 화면 기준 절대 방향: up=화면 위, down=화면 아래, left=화면 왼쪽, right=화면 오른쪽 */
window.SCOOTER_WORLDS = [
 {
  "no": 1,
  "id": "forest",
  "name": "반짝반짝 숲속 마을",
  "short": "숲속 마을",
  "theme": "forest",
  "ready": true,
  "range": [
   1,
   20
  ],
  "friends": [
   "rabbit",
   "fox",
   "bear",
   "squirrel"
  ],
  "stages": [
   {
    "no": 1,
    "title": "토끼 만나러 가기",
    "size": 3,
    "start": [
     2,
     1
    ],
    "goal": [
     0,
     1
    ],
    "stars": [
     [
      1,
      1
     ]
    ],
    "chests": [],
    "obstacles": [],
    "terrain": [],
    "friend": "rabbit",
    "mission": "토끼를 만나러 앞으로 가요!",
    "solution": [
     "up",
     "up"
    ]
   },
   {
    "no": 2,
    "title": "숲속 별 찾기",
    "size": 3,
    "start": [
     2,
     0
    ],
    "goal": [
     0,
     0
    ],
    "stars": [
     [
      1,
      0
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 1,
      "c": 2,
      "type": "rock"
     }
    ],
    "terrain": [],
    "friend": "rabbit",
    "mission": "숲속의 반짝이는 별을 모아요!",
    "solution": [
     "up",
     "up"
    ]
   },
   {
    "no": 3,
    "title": "다람쥐 만나기",
    "size": 4,
    "start": [
     3,
     1
    ],
    "goal": [
     0,
     1
    ],
    "stars": [
     [
      2,
      1
     ],
     [
      1,
      1
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 2,
      "c": 3,
      "type": "stump"
     }
    ],
    "terrain": [],
    "friend": "squirrel",
    "mission": "별 2개를 모으고 다람쥐를 만나러 가요!",
    "solution": [
     "up",
     "up",
     "up"
    ]
   },
   {
    "no": 4,
    "title": "꽃밭 보물 찾기",
    "size": 4,
    "start": [
     3,
     2
    ],
    "goal": [
     0,
     2
    ],
    "stars": [
     [
      2,
      2
     ],
     [
      1,
      2
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 2,
      "c": 0,
      "type": "flowerbush"
     },
     {
      "r": 1,
      "c": 3,
      "type": "flower"
     },
     {
      "r": 2,
      "c": 3,
      "type": "flowerbush"
     }
    ],
    "terrain": [],
    "friend": "rabbit",
    "mission": "꽃밭을 지나 반짝이는 별을 모아요!",
    "solution": [
     "up",
     "up",
     "up"
    ]
   },
   {
    "no": 5,
    "title": "숲속 집 도착",
    "size": 5,
    "start": [
     4,
     2
    ],
    "goal": [
     0,
     2
    ],
    "stars": [
     [
      3,
      2
     ],
     [
      1,
      2
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 2,
      "c": 4,
      "type": "flowerbush"
     },
     {
      "r": 2,
      "c": 0,
      "type": "mushroom"
     },
     {
      "r": 4,
      "c": 0,
      "type": "flower"
     }
    ],
    "terrain": [],
    "friend": "squirrel",
    "mission": "별 2개를 모으고 숲속 집에 도착해요!",
    "solution": [
     "up",
     "up",
     "up",
     "up"
    ]
   },
   {
    "no": 6,
    "title": "오른쪽 길로 이동",
    "size": 5,
    "start": [
     4,
     0
    ],
    "goal": [
     2,
     3
    ],
    "stars": [
     [
      3,
      0
     ],
     [
      2,
      0
     ],
     [
      2,
      2
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 4,
      "c": 2,
      "type": "rock"
     },
     {
      "r": 3,
      "c": 3,
      "type": "stump"
     },
     {
      "r": 1,
      "c": 1,
      "type": "flower"
     }
    ],
    "terrain": [],
    "friend": "fox",
    "mission": "오른쪽 명령으로 길을 따라가요!",
    "solution": [
     "up",
     "up",
     "right",
     "right",
     "right"
    ]
   },
   {
    "no": 7,
    "title": "사탕 보물 찾기",
    "size": 5,
    "start": [
     4,
     0
    ],
    "goal": [
     2,
     2
    ],
    "stars": [
     [
      3,
      1
     ],
     [
      2,
      1
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 4,
      "c": 3,
      "type": "flowerbush"
     },
     {
      "r": 1,
      "c": 1,
      "type": "mushroom"
     },
     {
      "r": 1,
      "c": 3,
      "type": "mushroom"
     }
    ],
    "terrain": [],
    "friend": "squirrel",
    "mission": "위쪽과 오른쪽을 섞어서 별 2개를 모아요!",
    "solution": [
     "up",
     "right",
     "up",
     "right"
    ]
   },
   {
    "no": 8,
    "title": "나무다리 건너기",
    "size": 6,
    "start": [
     5,
     1
    ],
    "goal": [
     2,
     4
    ],
    "stars": [
     [
      4,
      1
     ],
     [
      3,
      1
     ],
     [
      2,
      2
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 4,
      "c": 4,
      "type": "rock"
     },
     {
      "r": 1,
      "c": 1,
      "type": "stump"
     },
     {
      "r": 5,
      "c": 0,
      "type": "flower"
     }
    ],
    "terrain": [
     {
      "r": 0,
      "c": 3,
      "type": "water"
     },
     {
      "r": 1,
      "c": 3,
      "type": "water"
     },
     {
      "r": 2,
      "c": 3,
      "type": "bridge"
     },
     {
      "r": 3,
      "c": 3,
      "type": "water"
     },
     {
      "r": 4,
      "c": 3,
      "type": "water"
     },
     {
      "r": 5,
      "c": 3,
      "type": "water"
     }
    ],
    "friend": "fox",
    "mission": "나무다리를 건너 반대편 깃발까지 가요!",
    "solution": [
     "up",
     "up",
     "up",
     "right",
     "right",
     "right"
    ]
   },
   {
    "no": 9,
    "title": "곰돌이에게 선물 전달",
    "size": 6,
    "start": [
     4,
     0
    ],
    "goal": [
     0,
     3
    ],
    "stars": [
     [
      3,
      0
     ],
     [
      1,
      0
     ],
     [
      0,
      1
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 2,
      "c": 2,
      "type": "rock"
     },
     {
      "r": 4,
      "c": 3,
      "type": "stump"
     },
     {
      "r": 1,
      "c": 4,
      "type": "flowerbush"
     }
    ],
    "terrain": [],
    "friend": "bear",
    "mission": "별 3개를 모아 곰돌이에게 선물을 전해요!",
    "solution": [
     "up",
     "up",
     "up",
     "up",
     "right",
     "right",
     "right"
    ]
   },
   {
    "no": 10,
    "title": "황금 보물상자 발견",
    "size": 6,
    "start": [
     5,
     1
    ],
    "goal": [
     0,
     2
    ],
    "stars": [
     [
      4,
      1
     ],
     [
      3,
      1
     ],
     [
      1,
      2
     ]
    ],
    "chests": [
     [
      2,
      2
     ]
    ],
    "obstacles": [
     {
      "r": 5,
      "c": 4,
      "type": "stump"
     },
     {
      "r": 3,
      "c": 4,
      "type": "rock"
     },
     {
      "r": 4,
      "c": 0,
      "type": "flower"
     }
    ],
    "terrain": [],
    "friend": "fox",
    "mission": "보물상자를 열고 깃발까지 도착해요!",
    "solution": [
     "up",
     "up",
     "up",
     "right",
     "up",
     "up"
    ]
   },
   {
    "no": 11,
    "title": "왼쪽 꽃길 찾기",
    "size": 6,
    "start": [
     4,
     4
    ],
    "goal": [
     2,
     2
    ],
    "stars": [
     [
      3,
      4
     ],
     [
      2,
      4
     ],
     [
      2,
      3
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 4,
      "c": 1,
      "type": "rock"
     },
     {
      "r": 1,
      "c": 2,
      "type": "stump"
     },
     {
      "r": 3,
      "c": 2,
      "type": "flowerbush"
     },
     {
      "r": 4,
      "c": 0,
      "type": "flower"
     }
    ],
    "terrain": [],
    "friend": "rabbit",
    "mission": "왼쪽 명령으로 꽃길을 찾아가요!",
    "solution": [
     "up",
     "up",
     "left",
     "left"
    ]
   },
   {
    "no": 12,
    "title": "토끼의 당근 배달",
    "size": 7,
    "start": [
     6,
     1
    ],
    "goal": [
     3,
     1
    ],
    "stars": [
     [
      5,
      1
     ],
     [
      4,
      2
     ],
     [
      3,
      2
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 6,
      "c": 4,
      "type": "rock"
     },
     {
      "r": 5,
      "c": 3,
      "type": "stump"
     },
     {
      "r": 2,
      "c": 2,
      "type": "flowerbush"
     },
     {
      "r": 2,
      "c": 0,
      "type": "mushroom"
     },
     {
      "r": 1,
      "c": 4,
      "type": "flower"
     }
    ],
    "terrain": [],
    "friend": "rabbit",
    "mission": "별 3개를 모아 토끼에게 당근을 배달해요!",
    "solution": [
     "up",
     "up",
     "right",
     "right",
     "up",
     "left",
     "left"
    ]
   },
   {
    "no": 13,
    "title": "숲속 갈림길 통과",
    "size": 7,
    "start": [
     6,
     4
    ],
    "goal": [
     1,
     1
    ],
    "stars": [
     [
      5,
      4
     ],
     [
      3,
      2
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 4,
      "c": 2,
      "type": "rock"
     },
     {
      "r": 5,
      "c": 1,
      "type": "stump"
     },
     {
      "r": 2,
      "c": 0,
      "type": "flowerbush"
     },
     {
      "r": 1,
      "c": 4,
      "type": "mushroom"
     }
    ],
    "terrain": [],
    "friend": "fox",
    "mission": "갈림길을 지나 깃발까지 가요!",
    "solution": [
     "up",
     "up",
     "up",
     "left",
     "left",
     "left",
     "up",
     "up"
    ]
   },
   {
    "no": 14,
    "title": "별 3개 모으기",
    "size": 7,
    "start": [
     6,
     6
    ],
    "goal": [
     3,
     1
    ],
    "stars": [
     [
      4,
      6
     ],
     [
      4,
      4
     ],
     [
      3,
      3
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 5,
      "c": 3,
      "type": "rock"
     },
     {
      "r": 2,
      "c": 4,
      "type": "stump"
     },
     {
      "r": 5,
      "c": 4,
      "type": "flowerbush"
     },
     {
      "r": 2,
      "c": 0,
      "type": "flower"
     }
    ],
    "terrain": [],
    "friend": "squirrel",
    "mission": "별 3개를 모두 모아요!",
    "solution": [
     "up",
     "up",
     "left",
     "left",
     "left",
     "up",
     "left",
     "left"
    ]
   },
   {
    "no": 15,
    "title": "비밀 보물 동굴 찾기",
    "size": 7,
    "start": [
     6,
     1
    ],
    "goal": [
     2,
     2
    ],
    "stars": [
     [
      5,
      1
     ],
     [
      4,
      2
     ],
     [
      2,
      3
     ]
    ],
    "chests": [
     [
      2,
      4
     ]
    ],
    "obstacles": [
     {
      "r": 5,
      "c": 4,
      "type": "rock"
     },
     {
      "r": 3,
      "c": 1,
      "type": "stump"
     },
     {
      "r": 1,
      "c": 3,
      "type": "flowerbush"
     },
     {
      "r": 5,
      "c": 2,
      "type": "mushroom"
     }
    ],
    "terrain": [
     {
      "r": 3,
      "c": 3,
      "type": "tunnel"
     }
    ],
    "friend": "bear",
    "mission": "동굴을 지나 비밀 보물상자를 찾아요!",
    "solution": [
     "up",
     "up",
     "right",
     "right",
     "up",
     "right",
     "up",
     "left",
     "left"
    ]
   },
   {
    "no": 16,
    "title": "뒤쪽 길로 이동",
    "size": 8,
    "start": [
     1,
     0
    ],
    "goal": [
     1,
     4
    ],
    "stars": [
     [
      3,
      1
     ],
     [
      3,
      3
     ],
     [
      2,
      4
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 5,
      "c": 0,
      "type": "rock"
     },
     {
      "r": 2,
      "c": 2,
      "type": "stump"
     },
     {
      "r": 0,
      "c": 3,
      "type": "flowerbush"
     },
     {
      "r": 4,
      "c": 5,
      "type": "mushroom"
     }
    ],
    "terrain": [],
    "friend": "bear",
    "mission": "아래쪽 명령도 써서 깃발까지 가요!",
    "solution": [
     "down",
     "down",
     "right",
     "right",
     "right",
     "right",
     "up",
     "up"
    ]
   },
   {
    "no": 17,
    "title": "나무 장애물 피하기",
    "size": 8,
    "start": [
     7,
     0
    ],
    "goal": [
     1,
     0
    ],
    "stars": [
     [
      5,
      2
     ],
     [
      2,
      1
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 6,
      "c": 0,
      "type": "stump"
     },
     {
      "r": 5,
      "c": 0,
      "type": "rock"
     },
     {
      "r": 4,
      "c": 0,
      "type": "rock"
     },
     {
      "r": 3,
      "c": 0,
      "type": "stump"
     },
     {
      "r": 2,
      "c": 5,
      "type": "rock"
     },
     {
      "r": 0,
      "c": 2,
      "type": "flowerbush"
     },
     {
      "r": 6,
      "c": 1,
      "type": "rock"
     }
    ],
    "terrain": [],
    "friend": "squirrel",
    "mission": "나무 장애물을 피해 빙 둘러 가요!",
    "solution": [
     "right",
     "right",
     "up",
     "up",
     "up",
     "up",
     "up",
     "left",
     "left",
     "up"
    ]
   },
   {
    "no": 18,
    "title": "별 4개 수집하기",
    "size": 8,
    "start": [
     7,
     2
    ],
    "goal": [
     3,
     5
    ],
    "stars": [
     [
      5,
      2
     ],
     [
      5,
      4
     ],
     [
      4,
      3
     ],
     [
      3,
      4
     ]
    ],
    "chests": [],
    "obstacles": [
     {
      "r": 6,
      "c": 4,
      "type": "rock"
     },
     {
      "r": 2,
      "c": 2,
      "type": "stump"
     },
     {
      "r": 4,
      "c": 5,
      "type": "rock"
     },
     {
      "r": 2,
      "c": 4,
      "type": "flowerbush"
     },
     {
      "r": 5,
      "c": 6,
      "type": "mushroom"
     }
    ],
    "terrain": [],
    "friend": "bear",
    "mission": "별 4개를 모두 모아요!",
    "solution": [
     "up",
     "up",
     "right",
     "right",
     "up",
     "left",
     "left",
     "up",
     "right",
     "right",
     "right"
    ]
   },
   {
    "no": 19,
    "title": "숨겨진 보물 찾기",
    "size": 9,
    "start": [
     8,
     1
    ],
    "goal": [
     3,
     5
    ],
    "stars": [
     [
      6,
      1
     ],
     [
      7,
      4
     ],
     [
      4,
      5
     ]
    ],
    "chests": [
     [
      6,
      3
     ]
    ],
    "obstacles": [
     {
      "r": 8,
      "c": 4,
      "type": "rock"
     },
     {
      "r": 6,
      "c": 4,
      "type": "stump"
     },
     {
      "r": 3,
      "c": 4,
      "type": "rock"
     },
     {
      "r": 5,
      "c": 6,
      "type": "flowerbush"
     },
     {
      "r": 0,
      "c": 1,
      "type": "stump"
     },
     {
      "r": 1,
      "c": 5,
      "type": "rock"
     }
    ],
    "terrain": [],
    "friend": "fox",
    "mission": "보물상자를 열고 깃발까지 가요!",
    "solution": [
     "up",
     "up",
     "up",
     "right",
     "right",
     "down",
     "down",
     "right",
     "right",
     "up",
     "up",
     "up",
     "up"
    ]
   },
   {
    "no": 20,
    "title": "숲속 대모험 최종 미션",
    "size": 9,
    "start": [
     8,
     0
    ],
    "goal": [
     6,
     2
    ],
    "stars": [
     [
      6,
      0
     ],
     [
      4,
      1
     ],
     [
      3,
      3
     ],
     [
      5,
      4
     ]
    ],
    "chests": [
     [
      5,
      2
     ]
    ],
    "obstacles": [
     {
      "r": 8,
      "c": 4,
      "type": "rock"
     },
     {
      "r": 7,
      "c": 3,
      "type": "stump"
     },
     {
      "r": 6,
      "c": 4,
      "type": "rock"
     },
     {
      "r": 2,
      "c": 2,
      "type": "rock"
     },
     {
      "r": 6,
      "c": 1,
      "type": "stump"
     },
     {
      "r": 2,
      "c": 0,
      "type": "flowerbush"
     },
     {
      "r": 4,
      "c": 5,
      "type": "stump"
     }
    ],
    "terrain": [],
    "friend": "rabbit",
    "mission": "별과 보물을 모으고 마지막 깃발에 도착해요!",
    "solution": [
     "up",
     "up",
     "up",
     "up",
     "right",
     "right",
     "up",
     "right",
     "right",
     "down",
     "down",
     "left",
     "left",
     "down"
    ]
   }
  ]
 },
 {
  "no": 2,
  "id": "dino",
  "name": "신나는 공룡섬",
  "short": "공룡섬",
  "theme": "dino",
  "ready": false,
  "range": [
   21,
   40
  ],
  "friends": [
   "dino",
   "ptero",
   "tricera",
   "stego"
  ],
  "stages": []
 },
 {
  "no": 3,
  "id": "sea",
  "name": "신비한 바닷속",
  "short": "바닷속",
  "theme": "sea",
  "ready": false,
  "range": [
   41,
   60
  ],
  "friends": [
   "fish",
   "turtle",
   "octopus",
   "crab"
  ],
  "stages": []
 },
 {
  "no": 4,
  "id": "space",
  "name": "반짝이는 우주",
  "short": "우주",
  "theme": "space",
  "ready": false,
  "range": [
   61,
   80
  ],
  "friends": [
   "alien",
   "robot",
   "comet",
   "ufo"
  ],
  "stages": []
 }
];
