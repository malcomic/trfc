import { Request, Response } from 'express';
import { query } from '../config/db.js';

export const getTestimonials = async (req: Request, res: Response) => {
  try {
    const result = await query(
      'SELECT * FROM testimonials WHERE is_approved = true ORDER BY created_at DESC'
    );
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch testimonials' });
  }
};

export const getPendingTestimonials = async (req: Request, res: Response) => {
  try {
    const result = await query(
      'SELECT * FROM testimonials WHERE is_approved = false ORDER BY created_at DESC'
    );
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch pending testimonials' });
  }
};

export const createTestimonial = async (req: Request, res: Response) => {
  try {
    const { member_name, message, rating } = req.body;
    const result = await query(
      'INSERT INTO testimonials (member_name, message, rating, user_id) VALUES ($1, $2, $3, $4) RETURNING *',
      [member_name, message, rating, req.user?.id ?? null]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create testimonial' });
  }
};

export const approveTestimonial = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await query(
      'UPDATE testimonials SET is_approved = true WHERE id = $1 RETURNING *',
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Testimonial not found' });
    }
    const row = result.rows[0];
    const { awardApprovedTestimonial } = await import('../utils/captainPoints.js');
    await awardApprovedTestimonial(row.id, row.user_id).catch((error: Error) =>
      console.error('Captain testimonial points failed:', error?.message || error)
    );
    res.json(row);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to approve testimonial' });
  }
};

export const rejectTestimonial = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await query('DELETE FROM testimonials WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Testimonial not found' });
    }
    res.json({ message: 'Testimonial rejected and removed', id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to reject testimonial' });
  }
};
