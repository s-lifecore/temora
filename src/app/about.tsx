const STEPS = [
  {
    title: "案を持ち寄る",
    body: "ホストが会議を作って招待リンクを送ります。各自が好きな時間に、案と「譲れない条件」を出します。",
  },
  {
    title: "同じ基準で照らす",
    body: "AI が全案を判断軸ごとに ○△✕ で照らし、候補を最大3つに絞ります。誰の案かは決まるまで伏せます。",
  },
  {
    title: "みんなの承認で決める",
    body: "「これならいい」と思う案すべてに承認を付けます。必要な承認が集まった案に決まります。",
  },
];

const FAQ = [
  {
    q: "どんなときに使えますか？",
    a: "ハッカソンで作るもの、勉強会や LT 会のテーマ、サークルやゼミの企画など、チームで複数の案から1つに決めたいときに使えます。",
  },
  {
    q: "参加する人もログインが必要ですか？",
    a: "いいえ。ログインが必要なのは会議を作る人だけです。招待された人は、名前を入れるだけで参加できます。",
  },
  {
    q: "AI が決めてしまいませんか？",
    a: "決めません。AI は案を比べるための材料をそろえるだけで、どれにするかは参加した人の承認で決まります。",
  },
  {
    q: "返事をしない人がいたら止まりますか？",
    a: "止まりません。締切が来たら、それまでに集まった案や承認で次に進みます。",
  },
];

export function About() {
  return (
    <div className="mt-10 space-y-8 lg:mt-16 lg:space-y-12">
      <section>
        <h2 className="mb-3 font-bold">Temora の使い方</h2>
        <ol className="grid gap-3 lg:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card">
              <h3 className="text-sm font-semibold">
                <span className="mr-2 text-accent">{i + 1}</span>
                {s.title}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h2 className="mb-3 font-bold">よくある質問</h2>
        <dl className="card grid gap-x-10 gap-y-4 lg:grid-cols-2 lg:gap-y-6 lg:p-7">
          {FAQ.map((f) => (
            <div key={f.q}>
              <dt className="text-sm font-semibold">{f.q}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-muted">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
