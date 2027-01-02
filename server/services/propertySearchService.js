import { pool } from '../db.js';

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';
const normalizeDigits = (value) => value.replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit)));
let publicationColumnsPromise;

function publicationColumns() {
  if (!publicationColumnsPromise) {
    publicationColumnsPromise = pool.query(
      `SELECT table_name, column_name FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name IN ('projects', 'plots', 'plot_images')
         AND column_name = 'approval_status'`
    ).then(({ rows }) => new Set(rows.map((row) => row.table_name)));
  }
  return publicationColumnsPromise;
}

function budgetFromMessage(message) {
  const normalized = normalizeDigits(message.toLowerCase());
  const match = normalized.match(/([\d,.]+)\s*(crore|কোটি|লাখ|lac|lakh|ক?োটি|million|লক্ষ)/i);
  if (!match) return null;
  const amount = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(amount)) return null;
  const unit = match[2].toLowerCase();
  const multiplier = unit === 'crore' || unit === 'কোটি' ? 10_000_000
    : unit === 'million' ? 1_000_000 : 100_000;
  return amount * multiplier;
}

function messageNeedsPlots(message) {
  return /(plot|property|land|price|budget|available|inventory|under|below|within|লাখ|লক্ষ|কোটি|প্লট|জমি|দাম|মূল্য|উপলব্ধ|বাজেট)/i.test(message);
}

function messageNeedsProjects(message) {
  return /(project|development|where|location|প্রকল্প|প্রজেক্ট|কোথায়|লোকেশন)/i.test(message);
}

export async function searchChatProperties(message, intent = '') {
  const normalized = String(message || '').trim();
  const showProjects = intent === 'projects' || messageNeedsProjects(normalized);
  const showPlots = intent === 'plots' || messageNeedsPlots(normalized);
  const published = await publicationColumns();
  const projectVisibility = published.has('projects') ? "p.approval_status = 'published'" : 'TRUE';
  const projectsResult = await pool.query(
    `SELECT id, name, slug, location, description, cover_image, development_status
     FROM projects p WHERE ${projectVisibility}
     ORDER BY is_featured DESC, id DESC LIMIT 30`
  );
  const settingsResult = await pool.query("SELECT value FROM site_settings WHERE key = 'homepage_content'");
  const settings = settingsResult.rows[0]?.value || {};
  const company = {
    name: 'RC Property Development Ltd.',
    group: 'Real Capita Group',
    about: settings.about?.bodyEn || 'A real estate development company under Real Capita Group, focused on quality, location, and long-term property value.',
    offices: (Array.isArray(settings.footer?.offices) ? settings.footer.offices : []).map((office) => ({
      name: office.nameEn || '', address: office.address || '', phone: office.phone || '', email: office.email || '',
    })),
  };
  const projects = projectsResult.rows;
  const mentionedProject = projects.find((project) =>
    normalized.toLowerCase().includes(project.name.toLowerCase()) ||
    (project.location && normalized.toLowerCase().includes(project.location.toLowerCase()))
  );

  let plots = [];
  if (showPlots) {
    const params = [];
    const where = ["pl.status = 'available'"];
    if (published.has('plots')) where.push("pl.approval_status = 'published'");
    if (published.has('projects')) where.push("pr.approval_status = 'published'");
    if (mentionedProject) {
      params.push(mentionedProject.id);
      where.push(`pr.id = $${params.length}`);
    }
    const budget = budgetFromMessage(normalized);
    if (budget !== null && /(under|below|within|less|up to|maximum|max|under|এর মধ্যে|কম|সর্বোচ্চ|বাজেট)/i.test(normalized)) {
      params.push(budget);
      where.push(`pl.price <= $${params.length}`);
    }
    const { rows } = await pool.query(
      `SELECT pl.id, pl.project_id, pl.plot_number, pl.size_sqft, pl.price, pl.status,
              pl.facing, pl.possession_status, pr.name AS project_name, pr.slug AS project_slug,
              pr.location, COALESCE(pi.image_path, pr.cover_image) AS image
       FROM plots pl JOIN projects pr ON pr.id = pl.project_id
       LEFT JOIN LATERAL (
         SELECT image_path FROM plot_images
         WHERE plot_id = pl.id${published.has('plot_images') ? " AND approval_status = 'published'" : ''}
         ORDER BY id LIMIT 1
       ) pi ON TRUE
       WHERE ${where.join(' AND ')}
       ORDER BY pl.price ASC, pl.id DESC LIMIT 12`,
      params
    );
    plots = rows;
  }

  const propertyCards = showProjects && !showPlots
    ? projects.slice(0, 8).map((project) => ({
      type: 'project', id: project.id, name: project.name, slug: project.slug,
      location: project.location, description: project.description || '', image: project.cover_image,
    }))
    : showPlots ? plots.map((plot) => ({
      type: 'plot', ...plot,
    })) : [];

  return {
    company,
    projects,
    plots,
    propertyCards,
    hasPropertyIntent: showProjects || showPlots,
  };
}

export function propertyFactsForPrompt(result) {
  return JSON.stringify({
    company: result.company,
    projects: result.projects.slice(0, 20).map(({ id, name, location, description, development_status }) =>
      ({ id, name, location, description: String(description || '').slice(0, 700), development_status })),
    available_plots: result.plots.slice(0, 12).map(({ id, project_id, project_name, location, plot_number, size_sqft, price, facing, possession_status }) =>
      ({ id, project_id, project_name, location, plot_number, size_sqft, price, facing, possession_status })),
  });
}
