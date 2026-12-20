# Calorie-tracking-app

毎日食べたもののカロリーを入力・編集し、日ごとの合計をグラフで見るだけのアプリ。
Next.js 16 (App Router) + Supabase。Vercel にデプロイする前提。

## 機能

- 日付ごとに「食べたもの / kcal」を追加・編集・削除
- 過去によく入力した品（上位20件）をプルダウンから選んで入力
- 品名を入力すると、過去に入力したすべての品名から候補を絞り込んで表示（選ぶと kcal も入る）
- 「ランキング」タブで、入力回数の多い品の上位50件を表示（タップで入力欄へ）
- 表記ゆれ（「牛丼並盛」と「牛丼 並盛」など）を Claude で探し、選んだ名前に統合（記録の品名を一括変更）
- 品名からカロリーを Claude で推定して kcal 欄に入れる（そのまま直して登録できる）
- 料理の写真から品ごとのカロリーを Claude で推定 → 内容を確認・修正して登録
- その日に食べたものからたんぱく質・ビタミンDを Claude で推定して品ごとに保存（品名や kcal を変えると未推定に戻る）
- 1つのグラフに、日ごとの摂取カロリー（棒）と脂肪の増減の累計（折れ線）を表示（30日 / 90日 / 全期間、初期表示は全期間）。タップでその日を表示
- 脂肪の増減は 1日 2,200 kcal を基準に、脂肪1kg = 7,200 kcal で換算
- Supabase Auth のメール+パスワードでログイン（他アプリと同じユーザーでログイン可）

## 共有 Supabase への影響について

Salary-Management などと同じ Supabase プロジェクトを使う前提で、他アプリに影響しないようにしています。

- 作成・変更するのは `calorie_app_entries` テーブル（とそのインデックス・列）だけ（`calorie_app_` プレフィックス）。既存テーブル・関数・ポリシーには触れません
- データはユーザーごと（`user_id`）に分離
- RLS を有効にしてポリシーは作っていないので、anon キーからはこのテーブルを読み書きできません。
  アクセスは API ルートからのみで、リクエストの Supabase アクセストークンを検証した上で service role key を使います

## セットアップ

1. Supabase ダッシュボードの SQL Editor で `supabase/migrations/` の SQL を番号順に実行
   - [`001_create_calorie_app_entries.sql`](supabase/migrations/001_create_calorie_app_entries.sql)
   - [`002_add_protein_g.sql`](supabase/migrations/002_add_protein_g.sql)
   - [`003_add_vitamin_d_ug.sql`](supabase/migrations/003_add_vitamin_d_ug.sql)
2. Vercel のプロジェクトに環境変数を設定（値は他アプリと同じ Supabase のもの）

   | 変数 | 内容 |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase の Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon public key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role key（サーバー専用） |
   | `ANTHROPIC_API_KEY` | Claude API キー（写真からの推定に使用、サーバー専用） |

3. デプロイ

## ローカル開発

```bash
cp .env.example .env.local   # 値を埋める
npm install
npm run dev
```
