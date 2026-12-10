"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Penguin } from "@/components/character/penguin";
import { useSpeaker } from "@/components/character/use-speaker";
import { CHARACTER_NAME } from "@/lib/character";

// 캐릭터 단독 테스트 페이지: /character
const SAMPLE =
  `안녕하세요, 저는 Dueprint 상담 도우미 ${CHARACTER_NAME}야. 카톡에서 시급 약속 메시지랑 미지급 대화 세 개를 찾았어요.`;

export default function CharacterTest() {
  const { analyser, speaking, play, speakWithBrowser, stop } = useSpeaker();
  const [caption, setCaption] = useState("안녕하세요! 무엇을 도와드릴까요?");

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6">
      <Penguin className="w-80" analyser={analyser} speaking={speaking} caption={caption} />

      <div className="flex flex-wrap justify-center gap-2">
        <Button
          onClick={() => {
            setCaption(SAMPLE);
            speakWithBrowser(SAMPLE);
          }}
        >
          브라우저 음성으로 말하기
        </Button>
        <Button variant="outline" onClick={() => document.getElementById("audio-file")?.click()}>
          오디오 파일로 립싱크
        </Button>
        <Button variant="ghost" onClick={stop}>
          멈춤
        </Button>
        <input
          id="audio-file"
          type="file"
          accept="audio/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              setCaption(`(${f.name} 재생 중)`);
              play(f).catch((err) => setCaption(String(err)));
            }
            e.target.value = "";
          }}
        />
      </div>
      <p className="text-xs text-muted-foreground">{speaking ? "말하는 중" : "대기"}</p>
    </main>
  );
}
