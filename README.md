# nikechan-x

AIニケちゃんのX運用の道具をまとめたリポジトリです。本番はVPSの次の場所にあります。

```text
/opt/nikechan-x
```

2026-11-19にHermes gatewayをやめ、マスター専用Discord Bot「xangi」（`xangi-max` コンテナ）から直接使う形へ移しました。このディレクトリはxangiコンテナへ同じパスでマウントされます。ELYTH / からくり用の資材とセルフツイートは同日に削除しました。

## 役割分担

| 担当 | 内容 |
|---|---|
| Niuse（nikechan-muse） | メンション反応とハッシュタグ反応の起動、返信するか・RTするかの判断と文章。`/usr/local/sbin/nike-x-react`（rootが持つ入口。`xangi-max` コンテナの中でこのCLIを動かす）から呼ぶ。返信案はNiuseアプリのフィードで承認する |
| xangi | AIニュース投稿とスレッド掃除の定期起動（`/opt/nikechan/.xangi/schedules.jsonc` の `sch_x_*`） |
| このリポジトリのCLI | X API、guard、pending保存、記録、Discord通知 |

## 動いている機能

| 機能 | 入口 | 内容 |
|---|---|---|
| AIニュース投稿 | `scripts/x-job.sh ai-news` | 未投稿のAIキャラクターニュースを投稿する。LLMなし。Discordへは報告しない（2026-12-14から。失敗はxangiがエラーとして通知する） |
| メンション返信案 | Niuse → `nike-x-react` | メンションへの返信案を作り、Niuseアプリのフィードへ出す。承認されるまで投稿しない |
| ハッシュタグ反応 | Niuse → `nike-x-react` | `#AIニケちゃん` の投稿をRTするか判断して実行する。Discordへは報告しない |
| スレッド掃除 | `scripts/x-job.sh cleanup-threads` | 24時間を過ぎたX用Discordスレッドを消す。LLMなし |
| Xメモリ | `nikechan-x-memory.timer` → `scripts/x-memory-worker.mjs` | Xでのやり取りから記憶を作り、Supabaseへ保存する |

`x-job.sh` は同じジョブの重複起動を防ぎます。Codexで判断する `x-job.sh mention-reaction` と `x-job.sh hashtag-reaction` は、xangiから動かしていたときの入口です。

## 置いてあるもの

- `scripts/nikechan-x.mjs`: X運用CLI
- `scripts/x-job.sh`: 定期ジョブの入口
- `scripts/x-memory-*.mjs`, `scripts/lib-x-memory-*.mjs`, `scripts/x-memory-codex-model.py`: Xメモリ
- `profiles/nikechan-x/SOUL.md`: X上のAIニケちゃんの人格と公開境界
- `profiles/nikechan-x/skills/x-mention-reaction/`, `x-hashtag-reaction/`: Codexが読む方針と手順
- `docs/`: AIニュースへの質問返信、保存の復旧、Xメモリの一括取り込みの記録
- `deploy/sql/`: Supabase用SQL
- `test/`, `tests/`: `node --test test/*.mjs tests/*.mjs`

Git管理しないもの: `.env`、`.xangi/`（xAIの認証情報）、`state/`、`logs/`、`tmp/`、`discord_threads.json`、`node_modules/`

## CLI

Niuseが `nike-x-react` から使うコマンド:

```bash
node scripts/nikechan-x.mjs mention-context --json
node scripts/nikechan-x.mjs mention-propose --items-json '{"items":[...]}' --json
node scripts/nikechan-x.mjs mention-propose --items-json '{"items":[...]}' --revise <pending_id> --json
node scripts/nikechan-x.mjs mention-approve --pending-id <pending_id> --ids m1,m2 --expect-json '{"items":[...]}' --json
node scripts/nikechan-x.mjs hashtag-context --json
node scripts/nikechan-x.mjs hashtag-execute --items-json '{"items":[...]}' --json
```

メンション反応では、マスター（@tegnike）を含む除外対象の投稿者を、先頭の `@` と大文字・小文字を無視して照合します。未処理ログは候補から外し、後続の投稿を読みます。ハッシュタグ反応と共用の `checked_by_nikechan` は除外だけでは更新しません。保存済みの候補からの提案・再通知も防ぎ、過去の提案を含めて承認対象に除外投稿があれば、選択全体を送信前に止めます。

`mention-propose --json` は保存したpendingを、`mention-approve --json` と `hashtag-execute --json` は実行結果をJSONで出します。`--revise` は修正元のpendingの `candidates` で返信案を照合するので、あとで `mention-context` が走っても修正できます。修正元のpendingは `revisedInto` に新しいIDを持ち、承認できなくなります。修正元に実行済みの項目があれば、同じ相手へ2回投稿しないようエラーで止まります。`--pending-id` は今のpendingを先に探し、なければ新しい提案に置き換えられたpendingを探します。どちらも、IDが見つからないときと、そのpendingをすべて実行済みのときはエラーで止まります。`--pending-id` には `--ids` と `--expect-json` が要ります。`--expect-json` はNiuseがマスターに見せた控えで、`--ids` の項目ごとに `id`・`postId`・`replyAction`・`replyText`・`quoteAction`・`quoteText` を持ちます。項目の組か、どれか1つの欄でもpendingと違えば、Xへ何も出さずにエラーで止まります（無い文は空として比べます）。

xangiとDiscordで使うコマンド、手で使うコマンド:

```bash
node scripts/nikechan-x.mjs ai-news-tweet
node scripts/nikechan-x.mjs mention-context
node scripts/nikechan-x.mjs mention-propose --items-json '{"items":[...]}'
node scripts/nikechan-x.mjs notify-mention-pending --thread
node scripts/nikechan-x.mjs mention-resolve --text "全部OK" --thread-id <id> --notify
node scripts/nikechan-x.mjs mention-approve --thread-id <id> --ids m1
node scripts/nikechan-x.mjs thread-context --thread-id <id>
node scripts/nikechan-x.mjs hashtag-context
node scripts/nikechan-x.mjs hashtag-execute --items-json '{"items":[...]}' --notify --thread
node scripts/nikechan-x.mjs cleanup-threads
node scripts/nikechan-x.mjs post --action tweet --text "..." --max-length none
node scripts/nikechan-x.mjs state
node scripts/nikechan-x.mjs doctor
node scripts/nikechan-x.mjs preflight-live
node scripts/nikechan-x.mjs release-mode --set dry-run
```

`post` の文字数上限は既定で280（Xの重み付き文字数）です。`--max-length <数>` で上限を変え、`--max-length none` で文字数の確認だけを外します。秘密情報や運用名などのほかの確認は外れません。結果は常にJSONで標準出力に出ます（`dryRun`、`tweetId`、`url`、`action` など）。

記録先:

- ローカル: `state/run-state.json`, `state/activity.jsonl`, `state/pending-mention-reaction.json`, `state/last-*-result.json`
- Supabase（失敗しても処理は続ける）: `tweets`, `twitter_activity_logs`, `twitter_run_state`, `local_episodes`

`NIKECHAN_X_RELEASE_MODE=dry-run` の間はX APIを呼びません。投稿には `NIKECHAN_X_RELEASE_MODE=live` と `NIKECHAN_X_LIVE_ARMED=yes` の両方が必要です。切り替えは確認つきのCLIで行います。

```bash
node scripts/nikechan-x.mjs preflight-live
node scripts/nikechan-x.mjs release-mode --set live --confirm LIVE_X_POSTING
```

dry-run中のメンション反応・ハッシュタグ反応は、X投稿だけでなく `tweet_logs` のチェック済み更新と人物エピソードも書きません。

## 確認

```bash
# xangiコンテナの中から手で動かす
docker exec -w /opt/nikechan-x xangi-max scripts/x-job.sh cleanup-threads

# 定期ジョブの実行履歴
grep sch_x_ /opt/nikechan/.xangi/logs/scheduler.jsonl | tail

# Xメモリ
systemctl status nikechan-x-memory.timer --no-pager
docker exec -w /opt/nikechan-x xangi-max node scripts/x-memory-status.mjs
```

ファイルの所有者は `alice`（uid 1000、xangiコンテナ内の実行ユーザーと同じ）です。gitは `sudo -u alice git ...` で操作します。
