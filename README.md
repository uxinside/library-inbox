# 작은 도서관 입고

폰에서 책 바코드를 실시간으로 읽어 개인 서재 앱(Claude 아티팩트 '작은 도서관')에 들어갈 기록을 구글 시트 '입고 대기'에 쌓는 웹앱.

- 바코드: 브라우저 BarcodeDetector, 없으면 zxing-wasm (zxing-reader.js·zxing_reader.wasm, MIT)
- 저장: 구글 Apps Script 웹앱 (apps-script-Code.gs) → 시트 '입고 대기' + 드라이브 사진
- 서재 목록·비밀 키는 이 저장소에 없음. 폰에서 처음 한 번 설정 링크로 연결.
