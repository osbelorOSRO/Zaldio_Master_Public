const SEVERITY_WEIGHT = { info: 0, warn: 1, fail: 2 };

export function finding(input) {
  return {
    area: input.area,
    code: input.code,
    severity: input.severity ?? 'warn',
    message: input.message,
    file: input.file,
    line: input.line,
    fix: input.fix,
  };
}

function effectiveSeverity(item) {
  if (item.status === 'allowed' || item.status === 'known') return 'info';
  return item.severity;
}

export function shouldShow(severity, mode) {
  if (mode === 'report') return true;
  if (mode === 'warn') return SEVERITY_WEIGHT[severity] >= SEVERITY_WEIGHT.warn;
  if (mode === 'fail') return SEVERITY_WEIGHT[severity] >= SEVERITY_WEIGHT.fail;
  return true;
}

export function printFindings(findings, options) {
  const { mode } = options;
  if (options.format === 'json') {
    console.log(JSON.stringify({ mode, findings, summary: summarize(findings) }, null, 2));
    return;
  }

  const visible = findings.filter((item) =>
    shouldShow(effectiveSeverity(item), mode),
  );
  const counts = { info: 0, warn: 0, fail: 0 };
  const statuses = { new: 0, known: 0, allowed: 0 };
  for (const item of findings) {
    counts[effectiveSeverity(item)] += 1;
    statuses[item.status ?? 'new'] += 1;
  }

  if (visible.length === 0) {
    console.log(
      `architecture:check ok mode=${mode} findings=0 total(info=${counts.info}, warn=${counts.warn}, fail=${counts.fail}) status(new=${statuses.new}, known=${statuses.known}, allowed=${statuses.allowed})`,
    );
    return;
  }

  for (const item of visible) {
    const location = item.file
      ? `${item.file}${item.line ? `:${item.line}` : ''}`
      : 'repo';
    console.log(
      `[${item.area}][${effectiveSeverity(item).toUpperCase()}][${item.status ?? 'new'}][${item.code}] ${item.message}`,
    );
    console.log(`  file: ${location}`);
    if (item.baselineReason) console.log(`  baseline: ${item.baselineReason}`);
    if (item.fix) console.log(`  fix: ${item.fix}`);
  }
  console.log(
    `architecture:check summary mode=${mode} visible=${visible.length} total(info=${counts.info}, warn=${counts.warn}, fail=${counts.fail}) status(new=${statuses.new}, known=${statuses.known}, allowed=${statuses.allowed})`,
  );
}

export function hasBlockingFailures(findings, mode) {
  return (
    mode === 'fail' &&
    findings.some((item) => item.status === 'new' && item.severity === 'fail')
  );
}

function summarize(findings) {
  const summary = {
    severity: { info: 0, warn: 0, fail: 0 },
    status: { new: 0, known: 0, allowed: 0 },
  };
  for (const item of findings) {
    summary.severity[effectiveSeverity(item)] += 1;
    summary.status[item.status ?? 'new'] += 1;
  }
  return summary;
}
