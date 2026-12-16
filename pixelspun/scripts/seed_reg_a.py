"""Create the initial REG A Freestyle project as a draft that waits for the real song.

usage: PIXELSPUN_API_TOKEN=... python seed_reg_a.py [http://127.0.0.1:8787]
Nothing is generated until you upload the finished Suno audio in the Studio tab
(choose "Attach upload to this project").
"""
import os
import sys

import httpx

base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787"
brief = ("An ambitious entrepreneur builds an AI-powered media empire from limited resources, progressing from "
         "street-level survival to operating an animation studio, digital agency and capital markets enterprise. "
         "Use cinematic city environments, sophisticated streetwear, boardrooms, animated production studios, digital "
         "media assets and visually compelling entrepreneurial storytelling. Original character designs only.")
r = httpx.post(f"{base}/api/projects/draft", headers={"Authorization": f"Bearer {os.environ['PIXELSPUN_API_TOKEN']}"},
               json={"title": "REG A Freestyle", "aesthetic": "anime_premium+hiphop_cinematic+corporate_thriller",
                     "brief": brief, "aspect": "16:9", "resolution": "1080p"})
r.raise_for_status()
print("Draft project created:", r.json())
