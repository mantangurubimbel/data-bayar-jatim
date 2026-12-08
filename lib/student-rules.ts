// Grades where a student's previous school (Asal Sekolah) may be left empty:
// 7 SMP and 10 SMA are the first year of a new school level (see t_grade seed).
export const schoolOptionalGradeIds: readonly number[] = [7, 10];

export function isSchoolOptionalForGrade(gradeId: number | string | null | undefined) {
  return schoolOptionalGradeIds.includes(Number(gradeId));
}
