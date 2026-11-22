/**
 * Screen text in Thai and English (REQ-001 BR-20, AC-18, design T7). Every string on screen comes from
 * here; templates never hold text of their own.
 *
 * Source of the wording:
 * - error.LOGIN_FAILED (th) is the client's own wording (REQ-001 BR-7, R5-Q4, R6-Q9). Do not change it
 *   without the BA.
 * - The English text of every message is the team's translation (R7-Q7).
 * - All other Thai text is team wording for labels and errors the requirement describes without fixed
 *   words. The BA can change it here.
 */

export type Lang = 'th' | 'en';

const th = {
  'app.name': 'Ticket Workload',
  'nav.logout': 'ออกจากระบบ',
  'nav.organization': 'องค์กร',
  'lang.th': 'ไทย',
  'lang.en': 'EN',

  'signup.title': 'สมัครบัญชี',
  'signup.name': 'ชื่อ',
  'signup.email': 'อีเมล',
  'signup.password': 'รหัสผ่าน',
  'signup.phone': 'เบอร์โทร',
  'signup.phoneCountry': 'รหัสประเทศ',
  'signup.policy': 'ฉันยอมรับนโยบายความเป็นส่วนตัวและเงื่อนไขการใช้งาน',
  'signup.policyRead': 'อ่านนโยบายและเงื่อนไข',
  'signup.policySample': 'ข้อความตัวอย่าง: นโยบายความเป็นส่วนตัวและเงื่อนไขการใช้งานฉบับจริงจะมาแทนข้อความนี้ก่อนเปิดใช้งาน',
  'signup.submit': 'สมัคร',
  'signup.haveAccount': 'มีบัญชีแล้ว?',
  'signup.toLogin': 'เข้าสู่ระบบ',

  'password.minLength': 'อย่างน้อย 8 ตัว',
  'password.uppercase': 'ตัวพิมพ์ใหญ่',
  'password.lowercase': 'ตัวพิมพ์เล็ก',
  'password.digit': 'ตัวเลข',
  'password.symbol': 'สัญลักษณ์',
  'password.pass': 'ผ่าน',
  'password.fail': 'ไม่ผ่าน',

  'login.title': 'เข้าสู่ระบบ',
  'login.submit': 'เข้าสู่ระบบ',
  'login.noAccount': 'ยังไม่มีบัญชี?',
  'login.toSignup': 'สมัครบัญชี',

  'choose.title': 'เลือกองค์กร',
  'choose.hint': 'เลือกองค์กรที่จะใช้งานตอนนี้ สลับได้ทุกเมื่อจากแถบด้านบน',
  'choose.create': 'สร้างองค์กรใหม่',
  'role.ORG_ADMIN': 'แอดมิน',

  'none.title': 'คุณยังไม่มีองค์กร',
  'none.create': 'สร้างองค์กร',
  'none.wait': 'หรือรอให้แอดมินขององค์กรเชิญคุณเข้าร่วม',

  'create.title': 'สร้างองค์กร',
  'create.name': 'ชื่อองค์กร',
  'create.description': 'คำอธิบาย (ไม่บังคับ)',
  'create.package': 'แพ็กเกจ',
  'create.trialNote': 'องค์กรแรกของคุณได้ Trial 90 วัน แพ็กเกจที่เลือกจะเริ่มมีผลเมื่อ Trial หมด',
  'create.noTrialNote': 'คุณใช้ Trial ไปแล้ว แพ็กเกจที่เลือกจะมีผลทันที',
  'create.noPayment': 'ไม่มีการเก็บเงินจริง และไม่ต้องกรอกข้อมูลการชำระเงิน',
  'create.submit': 'สร้างองค์กร',
  'package.sample': 'ตัวอย่าง',

  'status.title': 'สถานะการใช้งาน',
  'status.trialLeft': 'วันที่เหลือใน Trial',
  'status.days': 'วัน',
  'status.trialEnds': 'Trial สิ้นสุด',
  'status.nextPackage': 'แพ็กเกจที่จะมีผลวันที่ 91',
  'status.noTrial': 'องค์กรนี้ไม่มี Trial',
  'status.currentPackage': 'แพ็กเกจปัจจุบัน',
  'status.effectiveFrom': 'มีผลตั้งแต่',
  'status.change': 'เปลี่ยนแพ็กเกจ',
  'status.changeConfirm': 'ยืนยันการเปลี่ยนแพ็กเกจ',
  'status.changed': 'เปลี่ยนแพ็กเกจแล้ว จะมีผลเมื่อ Trial หมดเหมือนเดิม',
  'status.timeZone': 'เวลาแสดงตามเขตเวลา',

  'error.LOGIN_FAILED': 'ไม่สำเร็จ อีเมลหรือรหัสผ่านไม่ถูกต้อง',
  'error.EMAIL_ALREADY_REGISTERED': 'อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบแทน',
  'error.ORGANIZATION_NAME_TAKEN': 'ชื่อองค์กรนี้ถูกใช้แล้ว',
  'error.NOT_A_MEMBER': 'คุณไม่ได้อยู่ในองค์กรนี้',
  'error.ORGANIZATION_ACCESS_DENIED': 'ไม่มีสิทธิ์ดูข้อมูลขององค์กรนี้',
  'error.NO_ORGANIZATION_CHOSEN': 'กรุณาเลือกองค์กรก่อน',
  'error.PACKAGE_CHANGE_ONLY_DURING_TRIAL': 'เปลี่ยนแพ็กเกจได้เฉพาะระหว่าง Trial',
  'error.UNKNOWN_PACKAGE': 'ไม่พบแพ็กเกจนี้',
  'error.VALIDATION_FAILED': 'กรุณาตรวจข้อมูลที่กรอก',
  'error.UNKNOWN': 'เกิดข้อผิดพลาด กรุณาลองใหม่',

  'field.REQUIRED': 'กรุณากรอกช่องนี้',
  'field.TOO_LONG': 'ยาวเกินไป',
  'field.INVALID_EMAIL': 'รูปแบบอีเมลไม่ถูกต้อง',
  'field.INVALID_PHONE': 'เบอร์โทรไม่ถูกต้องสำหรับประเทศที่เลือก',
  'field.PASSWORD_RULES': 'รหัสผ่านยังไม่ผ่านทุกเงื่อนไข',
  'field.PASSWORD_INVALID_CHARACTERS': 'รหัสผ่านมีตัวอักษรที่ใช้ไม่ได้ (ใช้ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข และสัญลักษณ์ ห้ามเว้นวรรค)',
  'field.POLICY_NOT_ACCEPTED': 'กรุณายอมรับนโยบายความเป็นส่วนตัวและเงื่อนไขการใช้งาน',
} as const;

export type MessageKey = keyof typeof th;

const en: Record<MessageKey, string> = {
  'app.name': 'Ticket Workload',
  'nav.logout': 'Log out',
  'nav.organization': 'Organisation',
  'lang.th': 'ไทย',
  'lang.en': 'EN',

  'signup.title': 'Create an account',
  'signup.name': 'Name',
  'signup.email': 'Email',
  'signup.password': 'Password',
  'signup.phone': 'Phone number',
  'signup.phoneCountry': 'Country code',
  'signup.policy': 'I accept the privacy policy and terms of use',
  'signup.policyRead': 'Read the policy and terms',
  'signup.policySample': 'Sample text: the real privacy policy and terms of use will replace this text before launch.',
  'signup.submit': 'Sign up',
  'signup.haveAccount': 'Already have an account?',
  'signup.toLogin': 'Log in',

  'password.minLength': 'At least 8 characters',
  'password.uppercase': 'An uppercase letter',
  'password.lowercase': 'A lowercase letter',
  'password.digit': 'A digit',
  'password.symbol': 'A symbol',
  'password.pass': 'passed',
  'password.fail': 'not passed',

  'login.title': 'Log in',
  'login.submit': 'Log in',
  'login.noAccount': 'No account yet?',
  'login.toSignup': 'Create an account',

  'choose.title': 'Choose an organisation',
  'choose.hint': 'Choose the organisation to work in now. You can switch any time from the top bar.',
  'choose.create': 'Create a new organisation',
  'role.ORG_ADMIN': 'Admin',

  'none.title': 'You have no organisation yet',
  'none.create': 'Create an organisation',
  'none.wait': 'or wait for an organisation admin to invite you',

  'create.title': 'Create an organisation',
  'create.name': 'Organisation name',
  'create.description': 'Description (optional)',
  'create.package': 'Package',
  'create.trialNote': 'Your first organisation gets a 90-day trial. The package you choose takes effect when the trial ends.',
  'create.noTrialNote': 'You have used your trial. The package you choose takes effect at once.',
  'create.noPayment': 'No real payment is taken and no payment details are needed.',
  'create.submit': 'Create organisation',
  'package.sample': 'Sample',

  'status.title': 'Subscription',
  'status.trialLeft': 'Days left in the trial',
  'status.days': 'days',
  'status.trialEnds': 'Trial ends',
  'status.nextPackage': 'Package from day 91',
  'status.noTrial': 'This organisation has no trial',
  'status.currentPackage': 'Current package',
  'status.effectiveFrom': 'In effect from',
  'status.change': 'Change package',
  'status.changeConfirm': 'Confirm package change',
  'status.changed': 'Package changed. It still takes effect when the trial ends.',
  'status.timeZone': 'Times shown in time zone',

  'error.LOGIN_FAILED': 'Login failed. The email or password is incorrect.',
  'error.EMAIL_ALREADY_REGISTERED': 'This email already has an account. Please log in instead.',
  'error.ORGANIZATION_NAME_TAKEN': 'This organisation name is already taken.',
  'error.NOT_A_MEMBER': 'You are not a member of this organisation.',
  'error.ORGANIZATION_ACCESS_DENIED': 'You cannot view this organisation.',
  'error.NO_ORGANIZATION_CHOSEN': 'Please choose an organisation first.',
  'error.PACKAGE_CHANGE_ONLY_DURING_TRIAL': 'The package can only be changed during the trial.',
  'error.UNKNOWN_PACKAGE': 'Package not found.',
  'error.VALIDATION_FAILED': 'Please check the details you entered.',
  'error.UNKNOWN': 'Something went wrong. Please try again.',

  'field.REQUIRED': 'This field is required',
  'field.TOO_LONG': 'Too long',
  'field.INVALID_EMAIL': 'Enter a valid email address',
  'field.INVALID_PHONE': 'Not a valid number for the chosen country',
  'field.PASSWORD_RULES': 'The password does not meet every rule yet',
  'field.PASSWORD_INVALID_CHARACTERS': 'The password has characters that are not allowed (English letters, digits and symbols only, no spaces)',
  'field.POLICY_NOT_ACCEPTED': 'Please accept the privacy policy and terms of use',
};

export const MESSAGES: Record<Lang, Record<MessageKey, string>> = { th, en };
