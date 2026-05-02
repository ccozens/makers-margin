import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  Timestamp,
  type QueryConstraint
} from 'firebase/firestore';
import { db } from '$lib/firebase';
import { getTaxYear } from '$lib/taxLogic';
import type { Sale, Expense, RecipeCard, Integration } from '$lib/types';

// ─── COLLECTION PATHS ─────────────────────────────────────────────────────────

const userCol = (uid: string) => `users/${uid}`;
const salesCol = (uid: string) => `${userCol(uid)}/sales`;
const expensesCol = (uid: string) => `${userCol(uid)}/expenses`;
const recipesCol = (uid: string) => `${userCol(uid)}/recipeCards`;
const integrationsCol = (uid: string) => `${userCol(uid)}/integrations`;

// ─── SALES ────────────────────────────────────────────────────────────────────

export async function getSales(uid: string, taxYear?: string): Promise<Sale[]> {
  const constraints: QueryConstraint[] = [orderBy('saleDate', 'desc')];
  if (taxYear) constraints.push(where('taxYear', '==', taxYear));
  const q = query(collection(db, salesCol(uid)), ...constraints);
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Sale);
}

export async function addSale(uid: string, data: Omit<Sale, 'id' | 'createdAt' | 'updatedAt' | 'taxYear'>): Promise<string> {
  const saleDate = data.saleDate instanceof Timestamp
    ? data.saleDate.toDate()
    : new Date();
  const taxYear = getTaxYear(saleDate);
  const ref = await addDoc(collection(db, salesCol(uid)), {
    ...data,
    taxYear,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  return ref.id;
}

export async function updateSale(uid: string, saleId: string, data: Partial<Sale>): Promise<void> {
  await updateDoc(doc(db, salesCol(uid), saleId), {
    ...data,
    updatedAt: serverTimestamp()
  });
}

export async function deleteSale(uid: string, saleId: string): Promise<void> {
  await deleteDoc(doc(db, salesCol(uid), saleId));
}

// ─── EXPENSES ─────────────────────────────────────────────────────────────────

export async function getExpenses(uid: string, taxYear?: string): Promise<Expense[]> {
  const constraints: QueryConstraint[] = [orderBy('expenseDate', 'desc')];
  if (taxYear) constraints.push(where('taxYear', '==', taxYear));
  const q = query(collection(db, expensesCol(uid)), ...constraints);
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Expense);
}

export async function addExpense(uid: string, data: Omit<Expense, 'id' | 'createdAt' | 'taxYear'>): Promise<string> {
  const expenseDate = data.expenseDate instanceof Timestamp
    ? data.expenseDate.toDate()
    : new Date();
  const taxYear = getTaxYear(expenseDate);
  const ref = await addDoc(collection(db, expensesCol(uid)), {
    ...data,
    taxYear,
    createdAt: serverTimestamp()
  });
  return ref.id;
}

export async function updateExpense(uid: string, expenseId: string, data: Partial<Expense>): Promise<void> {
  await updateDoc(doc(db, expensesCol(uid), expenseId), data);
}

export async function deleteExpense(uid: string, expenseId: string): Promise<void> {
  await deleteDoc(doc(db, expensesCol(uid), expenseId));
}

// ─── RECIPE CARDS ─────────────────────────────────────────────────────────────

export async function getRecipeCards(uid: string): Promise<RecipeCard[]> {
  const q = query(collection(db, recipesCol(uid)), orderBy('name', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as RecipeCard);
}

export async function getRecipeCard(uid: string, cardId: string): Promise<RecipeCard | null> {
  const snap = await getDoc(doc(db, recipesCol(uid), cardId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as RecipeCard;
}

export async function addRecipeCard(uid: string, data: Omit<RecipeCard, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const ref = await addDoc(collection(db, recipesCol(uid)), {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  return ref.id;
}

export async function updateRecipeCard(uid: string, cardId: string, data: Partial<RecipeCard>): Promise<void> {
  await updateDoc(doc(db, recipesCol(uid), cardId), {
    ...data,
    updatedAt: serverTimestamp()
  });
}

export async function deleteRecipeCard(uid: string, cardId: string): Promise<void> {
  await deleteDoc(doc(db, recipesCol(uid), cardId));
}

// ─── INTEGRATIONS ─────────────────────────────────────────────────────────────

export async function getIntegration(uid: string, platform: string): Promise<Integration | null> {
  const snap = await getDoc(doc(db, integrationsCol(uid), platform));
  if (!snap.exists()) return null;
  return { ...snap.data() } as Integration;
}

export async function setIntegration(uid: string, platform: string, data: Partial<Integration>): Promise<void> {
  await setDoc(doc(db, integrationsCol(uid), platform), data, { merge: true });
}

export async function disconnectIntegration(uid: string, platform: string): Promise<void> {
  await setDoc(doc(db, integrationsCol(uid), platform), { connected: false }, { merge: true });
}
