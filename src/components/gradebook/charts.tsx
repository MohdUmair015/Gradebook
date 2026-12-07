import {
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  BarChart,
  Bar,
  Cell,
} from "recharts";
import { useGradebook } from "@/lib/gradebook/context";
import { studentResult, scoreText } from "@/lib/gradebook/calculations";
const chartColors = [
  "var(--chart-primary)",
  "var(--chart-secondary)",
  "var(--pink-foreground)",
  "var(--peach-foreground)",
  "var(--blue-foreground)",
  "var(--yellow-foreground)",
];
function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value?: number | string; name?: string; payload?: { detail?: string } }>;
  label?: string | number;
}) {
  return active && payload?.length ? (
    <div className="chart-tooltip">
      <strong>{payload[0]?.payload?.detail ?? label}</strong>
      {payload.map((p, i) => (
        <p key={i} className="mt-1 text-muted-foreground">
          {p.name}:{" "}
          {typeof p.value === "number" && p.name !== "Students" ? scoreText(p.value) : p.value}
        </p>
      ))}
    </div>
  ) : null;
}
export function PerformanceChart() {
  const { data, analytics } = useGradebook();
  const average = analytics.overallAverage;
  const values = data.students.flatMap((student) => {
    const result = analytics.studentResults[student.id] ?? studentResult(student);
    return result.average === null
      ? []
      : [{ name: student.id, detail: `${student.name} · #${student.id}`, average: result.average }];
  });
  if (!values.length)
    return (
      <p className="empty-state text-muted-foreground">Record a mark to see student averages.</p>
    );
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          accessibilityLayer
          data={values}
          margin={{ top: 5, right: 14, bottom: 0, left: -20 }}
        >
          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="4 5" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(id) => `#${id}`}
            tickMargin={10}
            interval="preserveStartEnd"
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v}%`}
          />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--lavender)" }} />
          {average !== null && (
            <ReferenceLine
              isFront
              y={average}
              stroke="var(--mint-foreground)"
              strokeWidth={2}
              strokeDasharray="5 4"
            />
          )}
          <Bar
            dataKey="average"
            name="Student average"
            fill="var(--chart-primary)"
            radius={[4, 4, 0, 0]}
            maxBarSize={32}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
export function DistributionChart() {
  const { analytics } = useGradebook();
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          accessibilityLayer
          data={analytics.distribution}
          margin={{ left: -25, right: 20, top: 10, bottom: 0 }}
        >
          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="4 5" vertical={false} />
          <XAxis
            dataKey="name"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            tickMargin={10}
          />
          <YAxis
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
          />
          <Tooltip content={<ChartTooltip />} cursor={false} />
          <Bar
            dataKey="students"
            name="Students"
            radius={[5, 5, 0, 0]}
            maxBarSize={48}
            isAnimationActive={false}
          >
            {analytics.distribution.map((item, i) => (
              <Cell key={item.name} fill={chartColors[i]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
export function SubjectComparisonChart() {
  const { data, analytics } = useGradebook();
  const values = data.subjects.map((s) => ({
    name: s.name,
    average: analytics.subjectAverages[s.id] ?? null,
  }));
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          accessibilityLayer
          data={values}
          margin={{ left: -24, right: 16, top: 10, bottom: 0 }}
        >
          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="4 5" vertical={false} />
          <XAxis
            dataKey="name"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            tickMargin={10}
            interval="preserveStartEnd"
            tickFormatter={(v) =>
              v === "Computer Science" ? "Computing" : v === "Mathematics" ? "Maths" : v
            }
          />
          <YAxis
            domain={[0, 100]}
            tickFormatter={(v) => `${v}%`}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
          />
          <Tooltip content={<ChartTooltip />} cursor={false} />
          <Bar
            dataKey="average"
            name="Average"
            radius={[4, 4, 0, 0]}
            maxBarSize={30}
            isAnimationActive={false}
          >
            {values.map((v, i) => (
              <Cell key={v.name} fill={chartColors[i % chartColors.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
