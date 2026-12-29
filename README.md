# 한편씩

PDF·EPUB·DOCX·TXT 책을 연재물처럼 회차로 나눠 읽는 오프라인 웹앱입니다.

**https://read.wkim.dev**

- 목차와 장면이 바뀌는 곳(빈 줄, 장식 그림, 구분 기호)을 기준으로 자동 분편하고, 직접 합치거나 나눌 수 있습니다. AI 모델은 쓰지 않습니다.
- 회차 끝에서 다음 회차로 끊김 없이 이어집니다.
- 주석 번호를 위첨자로 표시하고, 누르면 주석을 팝업으로 보여줍니다. 연결하지 못한 번호는 위첨자로만 둡니다.
- 프로그래밍 책의 코드를 줄과 들여쓰기 그대로 보여주고, 한 번에 복사할 수 있습니다.
- 삽화와 표를 원래 있던 문단 사이에 보여줍니다. 누르면 크게 볼 수 있습니다.
- (시험 기능) 기기에 들어 있는 음성으로 문장을 따라가며 소리 내어 읽습니다. 책 내용은 기기 밖으로 나가지 않습니다.
- 메뉴와 버튼 크기를 4단계로 바꿀 수 있습니다.
- 배경 4가지마다 글자색 4가지와 밝기 5단계를 따로 고를 수 있습니다.
- 여러 권을 한 번에 추가하고, 책을 꾹 눌러 여러 권을 고르거나 다른 책 위로 끌어 폴더로 묶습니다. 삭제한 뒤 7초 동안 되돌릴 수 있습니다.
- 화면 언어는 한국어와 영어를 지원합니다. (`src/i18n/`)
- 책은 브라우저 저장소에만 저장되며 서버로 전송되지 않습니다.
- 처음 한 번 열어 두면 오프라인에서도 책 추가와 읽기가 됩니다.

## 설치
Chrome, Edge(Windows, macOS, Linux, Android)에서는 서재의 **설치** 버튼을 한 번 누르면 됩니다. iPhone은 iOS가 설치 버튼을 허용하지 않아 아래 순서를 따라야 합니다.

### iPhone
Safari로 위 주소를 열고 **공유 → 홈 화면에 추가**를 누릅니다. 책은 홈 화면에 설치한 앱에서 넣어 주세요. Safari와 설치한 앱은 저장소가 다릅니다.

## 자동 백업
| 환경 | 앱 안 복사본 | 파일 백업 |
|---|---|---|
| Windows, macOS, Linux, Android의 Chrome·Edge | 자동 | 고른 폴더에 자동 저장 (폴더 선택을 지원하는 버전) |
| iPhone, iPad | 자동 | 7일마다 알림, 한 번 눌러 파일 앱에 저장 |
| Safari(Mac), Firefox | 자동 | 7일마다 알림, 한 번 눌러 다운로드 |

원본 PDF는 자동 백업에 들어가지 않습니다. 필요하면 설정의 '직접 백업'에서 포함해 저장하세요.

## 제약
스캔 PDF는 OCR이 먼저 필요합니다. DRM 전자책과 구형 .doc는 지원하지 않습니다. 선이 없는 표나 복잡한 그림은 놓칠 수 있으며, '원본 쪽 보기'에서 확인할 수 있습니다.

## 개발 (Node 22.18 이상)
    npm ci
    npm run dev      # 처음에는 npm run build를 한 번 실행
    npm test
    npm run build    # dist/ 생성

| 위치 | 역할 |
|---|---|
| `src/core/pdf.ts` | PDF 글자 조각을 문단으로 복원 |
| `src/core/figures.ts` | 삽화와 표 찾기 |
| `src/core/quote.ts` | 작은 글씨 인용문 찾기 |
| `src/core/code.ts` | 코드 블록 찾기 (고정폭 글꼴, 상자, 줄 번호) |
| `src/i18n/` | 화면 문구. `ko.ts`와 같은 모양의 파일을 추가하고 `index.ts`에 등록하면 언어가 늘어남 |
| `src/core/notes.ts` | 주석 번호와 내용 연결 |
| `src/core/wrap.ts` | 줄 끝에서 끊긴 단어 판단 |
| `src/core/split.ts` | 분편, 직접 편집, LLM 프롬프트와 JSON 해석 |
| `src/core/others.ts` | EPUB, DOCX, TXT |
| `src/core/validate.ts` | 백업 파일 검사 |
| `src/auto.ts` | 자동 백업 |
| `src/install.ts` | 앱 설치 |
| `src/viewport.ts` | iOS 홈 화면 앱 화면 보정 |
| `src/main.ts` | 화면 |
| `scripts/` | 자산 복사, 고지문, 서비스 워커 생성 |

LLM 결과 형식: `{"starts":[{"b":블록번호,"t":"회차 제목"}]}`

## 배포
`release` 브랜치에 push하면 Vercel이 배포합니다.

## 라이선스
Apache License 2.0. Copyright 2026 William Dongyeon Kim (github.com/williamEKim)

재배포할 때는 `LICENSE`와 `NOTICE`를 함께 넣어 주세요. 글꼴과 라이브러리는 각자의 라이선스를 따릅니다: `THIRD_PARTY_NOTICES.txt`, `licenses/`

음성 시험 페이지는 ONNX Runtime Web(MIT), MeloTTS의 글자표(MIT), g2pkk의 발음 규칙(Apache 2.0)을 씁니다. 음성 모델([gnyong/melotts-kr-onnx](https://huggingface.co/gnyong/melotts-kr-onnx), MIT)은 저장소에 들어 있지 않고, 사용자가 누를 때 내려받습니다.
