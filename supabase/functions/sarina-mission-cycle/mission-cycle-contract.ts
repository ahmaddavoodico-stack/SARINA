export type MissionType =
  | "farm_onboarding"
  | "productivity_improvement"
  | "market_research"
  | "specialist_support"
  | "crop_health"
  | "soil_water"
  | "irrigation"
  | "general";

export type MissionStepType =
  | "intake" | "context" | "analysis" | "conversation" | "specialist"
  | "market_research" | "approval" | "execution" | "institutional" | "review" | "outcome";

export type MissionStepDefinition = {
  step_key: string;
  title: string;
  step_type: MissionStepType;
  depends_on: string[];
  requires_farmer_approval: boolean;
  input_refs: string[];
};

type StepSeed = Omit<MissionStepDefinition, "input_refs">;

const step = (
  step_key: string,
  title: string,
  step_type: MissionStepType,
  depends_on: string[] = [],
  requires_farmer_approval = false,
): StepSeed => ({ step_key, title, step_type, depends_on, requires_farmer_approval });

const TEMPLATES: Record<MissionType, readonly StepSeed[]> = {
  farm_onboarding: [
    step("collect_profile", "تکمیل شناخت مزرعه", "intake"),
    step("confirm_map", "تأیید محدوده و نقشه مزرعه", "context", ["collect_profile"], true),
    step("record_crops", "ثبت محصولات و چرخه کشت", "context", ["confirm_map"]),
    step("establish_baseline", "تهیه خط پایه وضعیت مزرعه", "analysis", ["record_crops"]),
    step("prepare_first_plan", "تهیه برنامه آغاز همکاری", "review", ["establish_baseline"]),
  ],
  productivity_improvement: [
    step("collect_evidence", "جمع‌آوری شواهد و مسئله مزرعه", "intake"),
    step("review_farm_context", "بررسی خاک، آب، محصول و شرایط مزرعه", "context", ["collect_evidence"]),
    step("analyze_constraints", "تحلیل محدودیت‌ها و فرصت‌ها", "analysis", ["review_farm_context"]),
    step("specialist_assessment", "ارزیابی متخصص در صورت نیاز", "specialist", ["analyze_constraints"], true),
    step("approve_intervention", "تأیید برنامه بهبود توسط کشاورز", "approval", ["specialist_assessment"], true),
    step("track_intervention", "پیگیری اجرای برنامه بهبود", "execution", ["approve_intervention"]),
    step("evaluate_outcome", "ارزیابی نتیجه و بهره‌وری", "outcome", ["track_intervention"]),
  ],
  market_research: [
    step("confirm_consent", "تأیید اجازه پژوهش بازار", "approval", [], true),
    step("prepare_research_brief", "آماده‌سازی اطلاعات مجاز محصول", "context", ["confirm_consent"]),
    step("market_research", "پژوهش بازار و فرصت‌های فروش", "market_research", ["prepare_research_brief"]),
    step("validate_findings", "اعتبارسنجی منابع و یافته‌ها", "review", ["market_research"]),
    step("present_options", "ارائه گزینه‌ها و تصمیم به کشاورز", "outcome", ["validate_findings"]),
  ],
  specialist_support: [
    step("collect_case", "ثبت مسئله و نیاز تخصصی", "intake"),
    step("prepare_case_context", "آماده‌سازی پرونده محدود و مرتبط", "context", ["collect_case"]),
    step("identify_specialist", "شناسایی متخصص واجد شرایط", "specialist", ["prepare_case_context"]),
    step("farmer_approval", "تأیید ارجاع توسط کشاورز", "approval", ["identify_specialist"], true),
    step("specialist_consultation", "مشاوره و بررسی تخصصی", "execution", ["farmer_approval"]),
    step("follow_up", "پیگیری نتیجه مشاوره", "outcome", ["specialist_consultation"]),
  ],
  crop_health: [
    step("collect_symptoms", "ثبت علائم و شواهد گیاه", "intake"),
    step("review_crop_context", "بررسی شرایط کشت و سوابق", "context", ["collect_symptoms"]),
    step("assess_crop_health", "ارزیابی وضعیت سلامت گیاه", "analysis", ["review_crop_context"]),
    step("specialist_review", "بررسی متخصص در صورت نیاز", "specialist", ["assess_crop_health"], true),
    step("farmer_next_steps", "تأیید گام بعدی توسط کشاورز", "approval", ["specialist_review"], true),
    step("check_result", "پیگیری و ارزیابی نتیجه", "outcome", ["farmer_next_steps"]),
  ],
  soil_water: [
    step("collect_soil_water_data", "جمع‌آوری اطلاعات خاک و آب", "intake"),
    step("review_tests", "بررسی آزمایش‌ها و شواهد موجود", "context", ["collect_soil_water_data"]),
    step("assess_constraints", "ارزیابی شوری، بافت و زهکشی", "analysis", ["review_tests"]),
    step("specialist_review", "بررسی متخصص خاک و آب", "specialist", ["assess_constraints"], true),
    step("agree_next_steps", "توافق بر گام‌های بعدی", "approval", ["specialist_review"], true),
    step("verify_progress", "پیگیری و ارزیابی اصلاحات", "outcome", ["agree_next_steps"]),
  ],
  irrigation: [
    step("collect_irrigation_data", "ثبت روش و برنامه آبیاری", "intake"),
    step("review_water_context", "بررسی آب، خاک و محصول", "context", ["collect_irrigation_data"]),
    step("analyze_irrigation", "تحلیل نیاز و محدودیت آبیاری", "analysis", ["review_water_context"]),
    step("specialist_review", "بررسی متخصص آبیاری در صورت نیاز", "specialist", ["analyze_irrigation"], true),
    step("farmer_approval", "تأیید برنامه پیشنهادی توسط کشاورز", "approval", ["specialist_review"], true),
    step("evaluate_irrigation", "پیگیری و ارزیابی نتیجه", "outcome", ["farmer_approval"]),
  ],
  general: [
    step("understand_request", "شناخت درخواست کشاورز", "intake"),
    step("gather_context", "جمع‌آوری اطلاعات ضروری", "context", ["understand_request"]),
    step("analyze_options", "تحلیل گزینه‌ها و محدودیت‌ها", "analysis", ["gather_context"]),
    step("farmer_decision", "ارائه گزینه‌ها و دریافت تصمیم", "approval", ["analyze_options"], true),
    step("follow_up", "پیگیری نتیجه", "outcome", ["farmer_decision"]),
  ],
};

export function isMissionType(value: unknown): value is MissionType {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(TEMPLATES, value);
}

export function buildMissionSteps(type: MissionType): MissionStepDefinition[] {
  return TEMPLATES[type].map((item) => ({ ...item, input_refs: [] }));
}

export function validateMissionStepGraph(steps: readonly MissionStepDefinition[]): string[] {
  const issues: string[] = [];
  if (!steps.length || steps.length > 20) return ["MISSION_STEP_COUNT_INVALID"];
  const seen = new Set<string>();
  for (const item of steps) {
    if (!/^[a-z][a-z0-9_]{1,59}$/.test(item.step_key) || seen.has(item.step_key)) {
      issues.push("MISSION_STEP_KEY_INVALID_OR_DUPLICATE");
    }
    if (!item.title.trim() || !Array.isArray(item.depends_on)) issues.push("MISSION_STEP_SHAPE_INVALID");
    if (item.depends_on.some((dependency) => !seen.has(dependency))) {
      issues.push("MISSION_STEP_DEPENDENCY_MUST_PRECEDE_STEP");
    }
    seen.add(item.step_key);
  }
  return [...new Set(issues)];
}
