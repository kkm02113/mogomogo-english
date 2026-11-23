export const schoolPhotoModel = 'rules/school-photo';
export const schoolAssessmentModel = 'teacher/school-assessment';

export function isSchoolModel(model?: string) {
  return model === schoolPhotoModel || model === schoolAssessmentModel;
}
