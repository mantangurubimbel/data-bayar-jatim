"use client";

import { useActionState, useState, type ChangeEvent } from "react";
import { createMasterSchool, type CreateMasterSchoolState } from "@/app/auth/actions";
import { buttonStyles } from "@/app/components/button-styles";
import { SubmitButton } from "@/app/components/submit-button";

const initialState: CreateMasterSchoolState = { error: null };

const inputClassName =
  "h-10 rounded-md border border-slate-300 px-3 text-sm font-normal text-slate-700 outline-none focus:border-[#2f6696]";
const labelClassName = "grid gap-2 text-sm font-bold text-slate-500";

export function NewSchoolForm({
  branchId,
  branchName,
  npsn,
  redirectTo,
}: {
  branchId: number;
  branchName: string;
  npsn: string;
  redirectTo: string;
}) {
  const [state, formAction] = useActionState(createMasterSchool, initialState);
  // Controlled fields so the input survives React's automatic form reset when the action returns an error.
  const [values, setValues] = useState({
    name: "",
    level: "",
    status: "",
    address: "",
    district: "",
    city: "",
    province: "Jawa Timur",
  });

  function field(name: keyof typeof values) {
    return {
      name,
      value: values[name],
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        setValues((current) => ({ ...current, [name]: event.target.value })),
    };
  }

  return (
    <form action={formAction} className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div>
        <p className="text-sm font-bold text-slate-800">Daftarkan Sekolah Baru</p>
        <p className="mt-1 text-xs font-semibold text-slate-500">
          Sekolah akan disimpan ke master sekolah dan langsung ditambahkan ke Data Sekolah {branchName}.
        </p>
      </div>

      <input name="branch_id" type="hidden" value={branchId} />
      <input name="npsn" type="hidden" value={npsn} />
      <input name="redirect_to" type="hidden" value={redirectTo} />

      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelClassName}>
          NPSN
          <input className={`${inputClassName} bg-slate-100`} value={npsn} readOnly />
        </label>
        <label className={labelClassName}>
          Nama Sekolah *
          <input className={inputClassName} {...field("name")} required maxLength={200} placeholder="Contoh: SMA NEGERI 1 SURABAYA" />
        </label>
        <label className={labelClassName}>
          Jenjang *
          <select className={inputClassName} {...field("level")} required>
            <option value="" disabled>
              Pilih jenjang
            </option>
            <option value="SD">SD / MI</option>
            <option value="SMP">SMP / MTs</option>
            <option value="SMA">SMA / SMK / MA</option>
          </select>
        </label>
        <label className={labelClassName}>
          Status *
          <select className={inputClassName} {...field("status")} required>
            <option value="" disabled>
              Pilih status
            </option>
            <option value="NEGERI">Negeri</option>
            <option value="SWASTA">Swasta</option>
          </select>
        </label>
        <label className={`${labelClassName} sm:col-span-2`}>
          Alamat
          <input className={inputClassName} {...field("address")} maxLength={300} />
        </label>
        <label className={labelClassName}>
          Kecamatan
          <input className={inputClassName} {...field("district")} maxLength={100} />
        </label>
        <label className={labelClassName}>
          Kota / Kabupaten *
          <input className={inputClassName} {...field("city")} required maxLength={100} />
        </label>
        <label className={labelClassName}>
          Provinsi *
          <input className={inputClassName} {...field("province")} required maxLength={100} />
        </label>
      </div>

      {state.error && (
        <p aria-live="polite" className="text-sm font-semibold text-red-600">
          {state.error}
        </p>
      )}

      <div className="flex justify-end">
        <SubmitButton className={buttonStyles.primary} pendingText="Menyimpan">
          Simpan & Daftarkan
        </SubmitButton>
      </div>
    </form>
  );
}
