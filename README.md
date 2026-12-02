# 沖縄本島 地番マップ（社内用）

消防活動時に現場の地番を調べるための iPhone 向け Web アプリ（PWA）です。

## 使い方（iPhone）
1. Safari で公開URLを開き、パスコードを入力
2. 共有ボタン →「ホーム画面に追加」
3. 初回は「設定」→「地図データを端末に保存」を実行（Wi-Fi推奨・約70MB）。以後は電波がなくても地番の表示・検索ができます

- **現在地**：GPS で今いる筆の地番を表示（もう一度押すと停止）
- **地番検索**：市町村 → 字・町名 → 地番（例 `153-3`、`153`）
- **写真**：航空写真に切り替え
- 画面中央の十字の下にある筆の地番が上部に表示されます。「コピー」で無線・報告用に文字をコピーできます

## データ
- 地番：法務省 登記所備付地図データ（G空間情報センター、2026年版）を加工。本島26市町村、公共座標の地図のみ（任意座標系は含みません）
- 背景地図：国土地理院 地理院タイル
- 地番は登記上のもので、住居表示とは異なる場合があります

## データ更新手順（開発者向け）
1. G空間情報センターから各市町村の ZIP を取得
2. `python -m mojxml <市町村>.geojson <ZIP>`（`pip install mojxml`）
3. `tools/prep.py` → `tools/rebuild_idx.py`
4. `tippecanoe -o data/chiban.pmtiles -Z14 -z14 --no-tile-size-limit --no-feature-limit --simplification=1 -L'{"file":"all.geojsonl","layer":"fude"}' -L'{"file":"pts.geojsonl","layer":"label"}'`
