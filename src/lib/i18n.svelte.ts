// UI language. Posts are written in one language; only the site's own words switch.
// Pages are CDN-cached for everyone, so the server always renders Korean and the
// reader's choice (or their browser's language) is applied after hydration.

export type Lang = "ko" | "en";

const STRINGS = {
  ko: {
    main: "메인",
    copyright: "© 2026 유정인",
    newPost: "새 글",
    signIn: "GitHub로 계속",
    diagram:
      "펜로즈 다이어그램 위의 글 지도. 점을 누르면 그 글로 이동하고, 선택한 글을 한 번 더 누르면 열려요. 끌어서 둘러보고, 가장자리를 안쪽으로 끌면 그 너머 우주로 넘어가요.",
    feynmanDiagram:
      "파인만 다이어그램 위의 글 지도. 한 주제가 한 가닥이고, 글은 가닥 위의 점이에요. 점을 누르면 선택하고, 한 번 더 누르면 열려요. 아래에서 주제를 고르면 그 주제의 가닥으로 넘어가요.",
    hawkingDiagram:
      "블랙홀 둘레의 글 지도. 한 주제가 한 우주이고, 글은 블랙홀에서 풀려나오는 곡선 위의 점이에요. 점을 누르면 선택하고, 한 번 더 누르면 열려요. 끌거나 화살표 키로 글을 넘기고, 아래에서 주제를 고르면 사건의 지평선을 지나 그 주제의 우주로 넘어가요.",
    universes: "주제",
    view: "보기",
    penrose: "펜로즈",
    feynman: "파인만",
    hawking: "호킹",
    penroseBio: "수리물리학자, 2020 노벨 물리학상\n특이점 정리, 펜로즈 다이어그램",
    feynmanBio: "이론물리학자, 1965 노벨 물리학상\n양자전기역학, 파인만 다이어그램",
    hawkingBio: "이론물리학자, 시간의 역사 저자\n호킹 복사, 블랙홀 열역학",
    universe: "우주",
    back: "다이어그램으로 돌아가기",
    prev: "이전 글",
    next: "다음 글",
    gateLink: "GitHub으로 로그인",
    gateRest: "해서 이모지를 남기세요!",
    reactingAs: "GitHub로 들어와 있어요",
    signOut: "로그아웃",
    language: "언어",
    allPosts: "모든 글",
    koreanOnly: "한국어로만 쓴 글이에요",
    wKo: "한국어",
    wEn: "English",
    wEnHint: "비워두면 발행할 때 Claude가 번역해요.",
    wEnMachine: "Claude가 번역했어요. 고치면 직접 쓴 번역으로 저장돼요.",
    wTitle: "제목",
    wWrite: "작성",
    wPreview: "미리보기",
    wImages: "이미지는 붙여넣거나 끌어다 놓기",
    wUploading: "업로드 중",
    wUploadFailed: "업로드 실패",
    wBody: "본문을 마크다운으로 써요.\n\n## 소제목, ```코드```, > 인용, $수식$을 쓸 수 있어요.",
    wPublish: "발행",
    wUpdate: "수정",
    edit: "수정",
    wSaving: "저장 중",
    wClose: "닫기 Esc",
    wDraft: "임시 글",
    wSaved: "저장했어요.",
    wNeed: "제목과 본문이 있어야 발행할 수 있어요.",
    wSlug: "주소",
    wSlugAuto: "자동",
    wDelete: "글 삭제",
    wConfirmDelete: "정말 삭제할까요? 되돌릴 수 없어요.",
    wYesDelete: "삭제",
    wCancel: "취소",
    wChars: "자",
    wAbout: "약",
    wMin: "분",
    wAll: "쓴 글",
    wNew: "새 글",
    wEmpty: "아직 없어요.",
    wInvalid: "오류",
    wLeave: "로그아웃",
  },
  en: {
    main: "Main",
    copyright: "© 2026 Jungin Yu",
    newPost: "New post",
    signIn: "Continue with GitHub",
    diagram:
      "Posts on a Penrose diagram. Click a dot to move to it, click the selected one again to open it. Drag to look around; drag an edge inward to cross into the universe beyond it.",
    feynmanDiagram:
      "Posts on a Feynman diagram. Each topic is one strand and each post a dot on it. Click a dot to select it, click it again to open it. Pick a topic below to cross to its strand.",
    hawkingDiagram:
      "Posts around a black hole. Each topic is a universe and each post a dot on the curve winding out of the hole. Click a dot to select it, click it again to open it. Drag or use the arrow keys to move through the posts; pick a topic below to fall through the horizon into its universe.",
    universes: "Topics",
    view: "View",
    penrose: "Penrose",
    feynman: "Feynman",
    hawking: "Hawking",
    penroseBio: "Mathematical physicist, Nobel 2020\nSingularity theorems, Penrose diagrams",
    feynmanBio: "Theoretical physicist, Nobel 1965\nQED, Feynman diagrams, path integrals",
    hawkingBio: "Cosmologist, A Brief History of Time\nHawking radiation, black hole entropy",
    universe: "universe",
    back: "Back to the diagram",
    prev: "Previous",
    next: "Next",
    gateLink: "Sign in with GitHub",
    gateRest: " to leave an emoji!",
    reactingAs: "Signed in with GitHub",
    signOut: "Sign out",
    language: "Language",
    allPosts: "All posts",
    koreanOnly: "Written in Korean only",
    wKo: "한국어",
    wEn: "English",
    wEnHint: "Leave empty and Claude translates it on publish.",
    wEnMachine: "Translated by Claude. Edit it and it is saved as yours.",
    wTitle: "Title",
    wWrite: "Write",
    wPreview: "Preview",
    wImages: "Paste or drop images",
    wUploading: "uploading",
    wUploadFailed: "upload failed",
    wBody: "Write the post in Markdown.\n\n## headings, ```code```, > quotes and $math$ work.",
    wPublish: "Publish",
    wUpdate: "Update",
    edit: "Edit",
    wSaving: "Saving",
    wClose: "Close Esc",
    wDraft: "Draft",
    wSaved: "Saved.",
    wNeed: "A title and body are needed to publish.",
    wSlug: "URL",
    wSlugAuto: "auto",
    wDelete: "Delete post",
    wConfirmDelete: "Delete it for good? This can't be undone.",
    wYesDelete: "Delete",
    wCancel: "Cancel",
    wChars: " chars",
    wAbout: "~",
    wMin: " min",
    wAll: "Your posts",
    wNew: "New post",
    wEmpty: "Nothing yet.",
    wInvalid: "invalid",
    wLeave: "Sign out",
  },
} as const;

export type StringKey = keyof (typeof STRINGS)["ko"];

export const i18n = $state({ lang: "ko" as Lang });

export const t = (key: StringKey): string => STRINGS[i18n.lang][key];

export function initLang(): void {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem("lang");
  } catch {
    /* storage blocked */
  }
  // a shared link can carry ?lang=en; it wins over what this browser chose before
  const asked = /[?&]lang=(en|ko)\b/.exec(location.search)?.[1];
  if (asked === "en" || asked === "ko") return setLang(asked, false);
  setLang(
    stored === "en" || stored === "ko" ? stored : /^ko/i.test(navigator.language) ? "ko" : "en",
    false,
  );
}

export function setLang(lang: Lang, remember = true): void {
  i18n.lang = lang;
  document.documentElement.lang = lang;
  if (!remember) return;
  try {
    localStorage.setItem("lang", lang);
  } catch {
    /* storage blocked */
  }
}
