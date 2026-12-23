// Backend mock: CV files, skills read from a CV, the roles and the tailored CV.
import { http, HttpResponse } from 'msw';
import type { CvDetailsField } from '@/features/cv/types/cvDetails';
import type { CvFileInfo, CvProfile } from '@/features/cv/types/cvProfile';
import type { TailoredCvRequest } from '@/features/cv/types/tailoredCv';
import { api, db } from '@/test/mockDb';
import { extractSkills } from '@/test/mock/offerQuery';

/**
 * The multipart/form-data file is read from the raw text: request.formData() in Node (undici)
 * does not recognise jsdom File objects – a problem of the test environment only.
 */
async function multipartFile(request: Request): Promise<{ name: string; size: number; text: string } | null> {
	const raw = await request.text();
	// part headers end with an empty line; the content lasts until the next "--granica" separator
	const m = raw.match(/name="file"; filename="([^"]*)"\r?\n(?:[^\r\n]+\r?\n)*\r?\n([\s\S]*?)\r?\n--/);
	return m ? { name: m[1], size: new TextEncoder().encode(m[2]).length, text: m[2] } : null;
}

const REQUIRED_CV_DETAILS: CvDetailsField[] = ['full_name', 'email', 'experience'];

/** Required personal details still empty (like cv_details.missing_fields in the backend). */
function missingCvDetails(): CvDetailsField[] {
	return REQUIRED_CV_DETAILS.filter(field => !db.config.cv_details[field]);
}

/** The CV profiles with ticked skills added to one of them (like cv_tailor.with_skills). */
function withSkills(profileId: CvProfile['id'], skills: CvProfile['skills']): CvProfile[] {
	return db.config.cv_profiles.map(p =>
		p.id === profileId ? { ...p, skills: [...p.skills, ...skills.filter(s => !p.skills.includes(s))] } : p,
	);
}

export const cvHandlers = [
	http.get(api('/cv/roles'), () => {
		const fromPhrases = db.config.keywords.map(k => k.split('|')[0].trim());
		const fromProfiles = db.config.cv_profiles.flatMap(p => p.roles);
		const roles = [...fromPhrases, ...fromProfiles].filter(
			(r, i, all) => all.findIndex(x => x.toLowerCase() === r.toLowerCase()) === i,
		);
		return HttpResponse.json({ roles, max_roles: 40, max_length: 80 });
	}),
	http.post(api('/cv/extract'), async ({ request }) => {
		const { text } = (await request.json()) as { text: string };
		return HttpResponse.json({ skills: extractSkills(text) });
	}),
	http.post(api('/cv/:id/file'), async ({ params, request }) => {
		const file = await multipartFile(request);
		if (!file) return HttpResponse.json({ error: "no file (field 'file')" }, { status: 400 });
		if (!/\.(pdf|docx|txt|md)$/i.test(file.name))
			return HttpResponse.json({ error: 'unsupported file type' }, { status: 400 });
		const info: CvFileInfo = { name: file.name, size: file.size, uploaded: '2026-11-11T12:00:00+00:00' };
		db.cvFiles[String(params.id)] = info;
		return HttpResponse.json({ file: info, skills: extractSkills(file.text), text_chars: file.text.length });
	}),
	http.get(api('/cv/tailor/:uid'), ({ request }) => {
		const profile = new URL(request.url).searchParams.get('profile') || db.tailorPreview.profile;
		return HttpResponse.json({ ...db.tailorPreview, profile, missing_details: missingCvDetails() });
	}),
	http.post(api('/cv/tailor/:uid'), async ({ request }) => {
		const body = (await request.json()) as TailoredCvRequest;
		const missing = missingCvDetails();
		if (missing.length)
			return HttpResponse.json(
				{ error: `fill in your details in My CVs first: ${missing.join(', ')}` },
				{ status: 400 },
			);
		db.lastTailorRequest = body;
		if (body.save_skills) db.config = { ...db.config, cv_profiles: withSkills(body.profile, body.skills) };
		// a string body: jsdom's Blob cannot be read by the fetch Response of every Node version (CI)
		return new HttpResponse('PK fake docx', {
			headers: {
				'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
				'Content-Disposition': 'attachment; filename="CV Jan Kowalski - Alfa.docx"',
			},
		});
	}),
	http.delete(api('/cv/:id/file'), ({ params }) => {
		const existed = String(params.id) in db.cvFiles;
		delete db.cvFiles[String(params.id)];
		return HttpResponse.json({ deleted: existed });
	}),
];
