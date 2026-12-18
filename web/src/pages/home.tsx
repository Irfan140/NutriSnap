import { useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Camera,
  ChartPie,
  ChevronDown,
  History,
  ScanLine,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Card, CardTitle, CardDescription } from "../components/ui/card";
import { PlayStoreIcon } from "../components/play-store-icon";
import { SITE, contactHref } from "../lib/site";
import { navigateToSection, routeHref } from "../lib/router";

const features = [
  {
    icon: ChartPie,
    title: "See the breakdown",
    text: "Check estimated calories, protein, carbs, fat and fiber alongside the vitamins in your meal.",
  },
  {
    icon: Sparkles,
    title: "Understand your score",
    text: "See what went into your meal’s score and get practical ideas for your next plate.",
  },
  {
    icon: History,
    title: "Revisit your meals",
    text: "Browse photos by date, reopen a report or check your average score and daily streak.",
  },
];

const steps = [
  [
    "Frame your plate",
    "Sign in with Google, then take a photo or choose one from your gallery. Include the whole meal in good light.",
  ],
  [
    "Tap Analyze meal",
    "NutriSnap uses AI to identify the foods in your photo and estimate their portions and nutrients.",
  ],
  [
    "Read your report",
    "Review your estimates and suggested swaps. Find the report again anytime in Meal history.",
  ],
];

const questions = [
  [
    "How accurate are the estimates?",
    "A photo can hide ingredients like cooking oil, dressings and fillings. Portion sizes can also be hard to judge. Treat the numbers as a guide.",
  ],
  [
    "What does the health score mean?",
    "NutriSnap gives each meal a score out of 100 based on its estimated nutritional balance. Open the report to see the reasoning behind the score.",
  ],
  [
    "Can I use a photo I already took?",
    "Yes. Select Choose from gallery on the home screen and pick a clear photo of your meal.",
  ],
  [
    "Can I delete a meal?",
    "Yes. Open Meal history, select the meal and use the delete option to remove its photo and analysis.",
  ],
];

function Download() {
  return (
    <Button href={SITE.playStoreUrl} size="lg" className="h-14 gap-3">
      <PlayStoreIcon className="size-6" />
      Get it on Google Play
    </Button>
  );
}

function ScoreRing({ score }: { score: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const filled = (score / 100) * c;
  return (
    <div
      className="relative size-16 shrink-0"
      role="img"
      aria-label={`Health score ${score} out of 100`}
    >
      <svg
        viewBox="0 0 84 84"
        className="size-16 -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          strokeWidth="9"
          className="stroke-emerald-100"
        />
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          className="stroke-emerald-500"
          strokeDasharray={`${filled} ${c}`}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-xl font-extrabold text-slate-900">{score}</span>
      </div>
    </div>
  );
}

function MealPreview() {
  const [showResult, setShowResult] = useState(true);
  return (
    <figure className="relative mx-auto w-full max-w-xl pb-12 sm:pb-16">
      <div className="relative overflow-hidden rounded-[2rem] bg-pine sm:rounded-[3rem]">
        <img
          src="/salmon.jpg"
          alt="Grilled salmon with vegetables"
          fetchPriority="high"
          className="aspect-square w-full sm:aspect-[6/5] object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-[8%] top-[18%] bottom-[32%] sm:bottom-[25%] text-sprout"
        >
          <span className="absolute top-0 left-0 size-9 rounded-tl-2xl border-t-4 border-l-4" />
          <span className="absolute top-0 right-0 size-9 rounded-tr-2xl border-t-4 border-r-4" />
          <span className="absolute bottom-0 right-0 size-9 rounded-br-2xl border-b-4 border-r-4" />
          <span className="absolute bottom-0 left-0 size-9 rounded-bl-2xl border-b-4 border-l-4" />
        </div>
      </div>
      <div className="absolute inset-x-[5%] bottom-0">
        {showResult ? (
          <Card className="rounded-3xl border-0 p-4 shadow-xl shadow-pine/10 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-600">
                  Salmon &amp; vegetables
                </p>
                <p className="text-3xl font-bold tracking-tight sm:text-4xl">
                  520 <span className="text-base font-medium">kcal</span>
                </p>
              </div>
              <div className="flex shrink-0 flex-col-reverse items-center sm:flex-row sm:gap-1">
                <span className="text-xs font-semibold sm:text-sm">
                  Health score
                </span>
                <ScoreRing score={82} />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-4 text-xs sm:text-sm">
              {["Protein 34g", "Carbs 45g", "Fat 18g"].map((item, i) => (
                <span className="flex items-center gap-1.5" key={item}>
                  <span
                    className={
                      [
                        "size-2 rounded-full bg-emerald-600",
                        "size-2 rounded-full bg-amber-400",
                        "size-2 rounded-full bg-violet-400",
                      ][i]
                    }
                  />
                  {item}
                </span>
              ))}
            </div>
          </Card>
        ) : null}
      </div>
      <Button
        variant="secondary"
        className="absolute top-[5%] right-[5%] h-8 gap-1 px-3 text-xs"
        aria-pressed={showResult}
        onClick={() => setShowResult(!showResult)}
      >
        <ScanLine className="size-4" />
        {showResult ? "Hide report" : "Show report"}
      </Button>
      <figcaption className="absolute top-[5%] left-[7%] flex h-8 items-center text-xs font-semibold tracking-wider text-white uppercase">
        Sample meal
      </figcaption>
    </figure>
  );
}

export default function HomePage() {
  return (
    <>
      <section className="mx-auto grid min-h-[calc(100dvh-5rem)] max-w-7xl items-center gap-12 px-5 py-12 sm:px-6 lg:grid-cols-2 lg:py-20">
        <div>
          <p className="mb-6 flex items-center gap-2 text-sm font-semibold text-emerald-700">
            <ScanLine className="size-5" />
            AI meal scanner for Android
          </p>
          <h1 className="text-[clamp(3.2rem,7.1vw,6.3rem)] leading-[1] font-semibold tracking-[-0.075em]">
            What’s on
            <br />
            <em className="font-serif font-normal tracking-[-0.06em] text-emerald-700">
              your plate?
            </em>
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-slate-600">
            Snap a meal to estimate calories and macros, understand your health
            score and find simple ways to balance your next plate.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-6">
            <Download />
            <Button
              variant="ghost"
              className="px-0 hover:bg-transparent"
              onClick={() => navigateToSection("how-it-works")}
            >
              How it works <ArrowDown className="size-4" />
            </Button>
          </div>
        </div>
        <MealPreview />
      </section>
      <section
        id="features"
        className="scroll-mt-20 bg-pine text-white"
        aria-label="Features"
      >
        <div className="mx-auto grid max-w-7xl gap-10 px-6 py-16 md:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => (
            <div key={title}>
              <Icon className="mb-5 size-8 text-sprout" />
              <CardTitle className="text-xl text-white">{title}</CardTitle>
              <CardDescription className="mt-3 max-w-sm text-base text-emerald-50/80">
                {text}
              </CardDescription>
            </div>
          ))}
        </div>
      </section>
      <section
        id="how-it-works"
        className="mx-auto grid max-w-7xl scroll-mt-20 gap-10 px-6 py-20 lg:grid-cols-2"
      >
        <div>
          <Camera className="mb-6 size-9 text-emerald-700" />
          <h2 className="max-w-md text-5xl font-semibold tracking-tight">
            From photo to meal report
          </h2>
        </div>
        <ol className="divide-y divide-pine/15">
          {steps.map(([title, text], i) => (
            <li key={title} className="flex gap-5 py-6 first:pt-0">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sprout font-bold text-pine">
                {i + 1}
              </span>
              <div>
                <CardTitle>{title}</CardTitle>
                <CardDescription className="mt-2 text-base text-slate-600">
                  {text}
                </CardDescription>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className="bg-white">
        <div
          id="faq"
          className="mx-auto grid max-w-7xl scroll-mt-20 gap-10 px-6 py-20 lg:grid-cols-2"
        >
          <div>
            <h2 className="text-5xl font-semibold tracking-tight">
              Common questions
            </h2>
            <Button
              variant="ghost"
              className="mt-4 px-0 text-emerald-700 hover:bg-transparent"
              href={contactHref()}
            >
              Contact us <ArrowUpRight className="size-4" />
            </Button>
          </div>
          <div className="divide-y divide-pine/15">
            {questions.map(([question, answer]) => (
              <details key={question} className="group py-5 first:pt-0">
                <summary className="flex items-center justify-between gap-4 font-semibold">
                  {question}
                  <ChevronDown className="size-5 shrink-0 group-open:rotate-180" />
                </summary>
                <p className="mt-3 leading-relaxed text-slate-600">{answer}</p>
              </details>
            ))}
            <details id="tech" className="group scroll-mt-28 py-5">
              <summary className="flex items-center justify-between font-semibold">
                How is NutriSnap built?
                <ChevronDown className="size-5 group-open:rotate-180" />
              </summary>
              <p className="mt-3 leading-relaxed text-slate-600">
                The mobile app uses Expo and React Native. A Bun API and BullMQ
                workers handle meal analysis using OpenAI, with PostgreSQL for
                meal history. This site uses React and Vite.{" "}
                <a className="underline" href={SITE.githubUrl}>
                  Explore the code on GitHub
                </a>
                .
              </p>
            </details>
          </div>
        </div>
      </section>
      <section className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-8 px-6 py-16">
        <div className="max-w-xl">
          <h2 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
            <ShieldCheck />
            Your photos and data
          </h2>
          <p className="mt-3 leading-relaxed text-slate-600">
            Meal photos go to private storage for analysis. Read our{" "}
            <a className="underline" href={routeHref("privacy")}>
              privacy policy
            </a>{" "}
            or{" "}
            <a className="underline" href={routeHref("delete-account")}>
              request account deletion by email
            </a>
            .
          </p>
        </div>
        <Download />
      </section>
    </>
  );
}
